import fs from 'fs';
import path from 'path';
import { DepartmentKey } from '@prisma/client';
import { prisma } from '../config/prisma';

const SENTINEL_TABLES = [
  'store_categories',
  'store_suppliers',
  'inventory_items',
  'inventory_transactions',
  'stock_adjustment_requests',
  'menu_items',
  'recipe_ingredients',
  'kitchen_orders',
  'kitchen_order_items',
  'food_wastage_logs',
  'maintenance_requests',
  'maintenance_materials',
  'diesel_tanks',
  'diesel_generators',
  'diesel_transactions',
  'electricity_meters',
  'electricity_readings',
  'electricity_bills',
  'power_outage_logs',
  'ops_notifications',
  'ops_audit_logs',
];

/**
 * Splits a PostgreSQL script into individual executable statements while preserving
 * dollar-quoted blocks (`DO $$ ... END $$;`) intact.
 */
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inDollarQuote = false;
  let inSingleQuote = false;
  let i = 0;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Skip single-line comments when not inside quotes
    if (!inDollarQuote && !inSingleQuote && ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }

    // Toggle $$ blocks
    if (!inSingleQuote && ch === '$' && next === '$') {
      inDollarQuote = !inDollarQuote;
      current += '$$';
      i += 2;
      continue;
    }

    // Toggle single-quoted strings outside $$ blocks
    if (!inDollarQuote && ch === "'") {
      if (inSingleQuote && next === "'") {
        current += "''";
        i += 2;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      current += ch;
      i++;
      continue;
    }

    // Statement terminator
    if (!inDollarQuote && !inSingleQuote && ch === ';') {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push(trimmed);
      }
      current = '';
      i++;
      continue;
    }

    current += ch;
    i++;
  }

  const tail = current.trim();
  if (tail.length > 0) {
    statements.push(tail);
  }
  return statements;
}

let bootstrapPromise: Promise<void> | null = null;
let bootstrapDone = false;

async function isOpsSchemaAlreadyReady(): Promise<boolean> {
  try {
    const tableRows = await prisma.$queryRawUnsafe<Array<{ cnt: number }>>(
      `SELECT COUNT(*)::int AS cnt
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name IN (${SENTINEL_TABLES.map((t) => `'${t}'`).join(', ')})`
    );
    const tableCount = Number(tableRows[0]?.cnt ?? 0);
    if (tableCount < SENTINEL_TABLES.length) {
      return false;
    }

    const enumRows = await prisma.$queryRawUnsafe<Array<{ cnt: number }>>(
      `SELECT COUNT(*)::int AS cnt
       FROM pg_enum e
       JOIN pg_type t ON t.oid = e.enumtypid
       WHERE t.typname = 'staff_role' AND e.enumlabel = 'utilities_manager'`
    );
    return Number(enumRows[0]?.cnt ?? 0) > 0;
  } catch {
    return false;
  }
}

const GOMBE_SYNC_SETTING_KEY = 'gombe_inventory_82_v1';

const GOMBE_TARGET_CATEGORIES = [
  {
    name: 'Single Room',
    slug: 'single-room',
    description: 'Clean, comfortable single room in Gombe with air conditioning, fast Wi-Fi, and 24/7 power supply.',
    basePricePerNight: 26875,
    maxGuests: 2,
    amenities: ['Single/Queen Bed', 'Air Conditioning', 'High-Speed Wi-Fi', 'Smart TV', '24/7 Power Supply'],
    roomCount: 27,
    roomPrefix: 'S',
    floorLabel: 'Floor 1',
  },
  {
    name: 'Old Exclusive Rooms',
    slug: 'old-exclusive-rooms',
    description: 'Classic spacious exclusive room offering reliable comfort, work space, and full hotel service.',
    basePricePerNight: 60000,
    maxGuests: 2,
    amenities: ['King Bed', 'Air Conditioning', 'Work Desk', 'High-Speed Wi-Fi', 'Smart TV', '24/7 Power Supply'],
    roomCount: 10,
    roomPrefix: 'OE',
    floorLabel: 'Floor 2',
  },
  {
    name: 'New Exclusive Rooms',
    slug: 'new-exclusive-rooms',
    description: 'Newly upgraded modern exclusive room with refined finishes, king bed, and executive amenities.',
    basePricePerNight: 60000,
    maxGuests: 2,
    amenities: ['King Bed', 'Modern En-Suite Bath', 'Air Conditioning', 'Smart TV', 'High-Speed Wi-Fi', 'Mini Fridge'],
    roomCount: 34,
    roomPrefix: 'NE',
    floorLabel: 'Floor 3',
  },
  {
    name: 'Executive Suites',
    slug: 'executive-suites',
    description: 'Spacious executive suite with sitting area, work desk, and premium hospitality for business travelers.',
    basePricePerNight: 80000,
    maxGuests: 3,
    amenities: ['King Bed', 'Sitting Lounge', 'Executive Desk', 'High-Speed Wi-Fi', 'Mini-Bar', '24/7 Room Service'],
    roomCount: 6,
    roomPrefix: 'EX',
    floorLabel: 'Floor 4',
  },
  {
    name: 'Ambassadorial Suite',
    slug: 'ambassadorial-suite',
    description: 'Distinguished VIP suite with private lounge area and attentive hospitality for senior guests.',
    basePricePerNight: 60000,
    maxGuests: 3,
    amenities: ['Master King Bed', 'Private Lounge', 'Air Conditioning', 'Smart TV', 'VIP Hospitality'],
    roomCount: 2,
    roomPrefix: 'AMB',
    floorLabel: 'Floor 5 (VIP)',
  },
  {
    name: 'Presidential Suite',
    slug: 'presidential-suite',
    description: 'Flagship top-floor Presidential Suite with expansive living area, dining space, and dedicated VIP care.',
    basePricePerNight: 150000,
    maxGuests: 4,
    amenities: ['Master King Suite', 'Private Living & Dining', 'Luxury Bath', 'Priority Concierge', '24/7 VIP Service'],
    roomCount: 3,
    roomPrefix: 'PRS',
    floorLabel: 'Floor 6 (Presidential)',
  },
];

const GOMBE_LEGACY_SLUGS = ['economy', 'business-class', 'signature'];

/**
 * One-time, safe, idempotent sync updating Gombe Branch to 82 physical rooms
 * across its official room categories and tariff rates, without breaking existing bookings.
 */
async function syncGombeInventoryOnce(): Promise<void> {
  const alreadySynced = await prisma.siteSetting.findUnique({
    where: { key: GOMBE_SYNC_SETTING_KEY },
  });
  if (alreadySynced?.value === 'done') {
    return;
  }

  const gombe = await prisma.branch.findUnique({
    where: { slug: 'gombe' },
    include: {
      roomCategories: true,
      rooms: { orderBy: { roomNumber: 'asc' } },
    },
  });

  if (!gombe) {
    return;
  }

  console.log(`[OpsBootstrap] Syncing Gombe Branch inventory to 82 rooms (current: ${gombe.rooms.length})...`);

  // 1. Ensure Gombe has all operational departments active
  const requiredDepts: Array<{ name: string; departmentKey: DepartmentKey }> = [
    { name: 'Food & Beverages', departmentKey: 'food_and_beverage' },
    { name: 'Procurement (Store)', departmentKey: 'procurement' },
    { name: 'Maintenance', departmentKey: 'maintenance' },
    { name: 'Utilities (Diesel & Power)', departmentKey: 'utilities' },
  ];
  for (const dept of requiredDepts) {
    await prisma.branchDepartment.upsert({
      where: {
        branchId_departmentKey: {
          branchId: gombe.id,
          departmentKey: dept.departmentKey,
        },
      },
      update: { isActive: true },
      create: {
        branchId: gombe.id,
        name: dept.name,
        departmentKey: dept.departmentKey,
        isActive: true,
      },
    });
  }

  // 2. Upsert the 6 official Gombe categories
  const defaultImg =
    gombe.heroImage &&
    gombe.heroImage !== '/hero-main.jpg' &&
    gombe.heroImage !== '/experience-story.jpg'
      ? gombe.heroImage
      : null;
  const catBySlug = new Map<string, string>();
  for (const spec of GOMBE_TARGET_CATEGORIES) {
    const cat = await prisma.roomCategory.upsert({
      where: {
        branchId_slug: {
          branchId: gombe.id,
          slug: spec.slug,
        },
      },
      update: {
        name: spec.name,
        description: spec.description,
        basePricePerNight: spec.basePricePerNight,
        maxGuests: spec.maxGuests,
        amenities: spec.amenities,
        isActive: true,
      },
      create: {
        branchId: gombe.id,
        name: spec.name,
        slug: spec.slug,
        description: spec.description,
        basePricePerNight: spec.basePricePerNight,
        maxGuests: spec.maxGuests,
        amenities: spec.amenities,
        images: defaultImg ? [defaultImg] : [],
        isActive: true,
      },
    });
    catBySlug.set(spec.slug, cat.id);
  }

  // 3. Reassign existing rooms from legacy sample categories (economy, business-class, signature)
  //    so zero physical room IDs or historical booking foreign keys are ever broken.
  const legacyCats = gombe.roomCategories.filter((c) => GOMBE_LEGACY_SLUGS.includes(c.slug));
  const legacyCatIds = new Set(legacyCats.map((c) => c.id));
  const legacyRooms = gombe.rooms.filter((r) => legacyCatIds.has(r.categoryId));

  // Map legacy rooms cleanly: economy -> single-room, business-class -> executive-suites, signature -> presidential-suite (overflow -> new-exclusive-rooms)
  const slugToLegacyTarget: Record<string, string> = {
    economy: 'single-room',
    'business-class': 'executive-suites',
    signature: 'presidential-suite',
  };
  const legacyIdToSlug = new Map(legacyCats.map((c) => [c.id, c.slug]));
  const assignedPerSlug = new Map<string, number>();

  for (const room of legacyRooms) {
    const oldSlug = legacyIdToSlug.get(room.categoryId) || 'economy';
    let targetSlug = slugToLegacyTarget[oldSlug] || 'single-room';
    const targetSpec = GOMBE_TARGET_CATEGORIES.find((s) => s.slug === targetSlug)!;
    const currentAssigned = assignedPerSlug.get(targetSlug) ?? 0;
    if (currentAssigned >= targetSpec.roomCount) {
      targetSlug = 'new-exclusive-rooms';
    }
    const nextCatId = catBySlug.get(targetSlug)!;
    await prisma.room.update({
      where: { id: room.id },
      data: { categoryId: nextCatId },
    });
    assignedPerSlug.set(targetSlug, (assignedPerSlug.get(targetSlug) ?? 0) + 1);
  }

  // Deactivate or delete legacy sample categories safely
  for (const oldCat of legacyCats) {
    const bookingCount = await prisma.booking.count({ where: { categoryId: oldCat.id } });
    if (bookingCount === 0) {
      await prisma.roomCategory.delete({ where: { id: oldCat.id } }).catch(async () => {
        await prisma.roomCategory.update({ where: { id: oldCat.id }, data: { isActive: false } });
      });
    } else {
      await prisma.roomCategory.update({ where: { id: oldCat.id }, data: { isActive: false } });
    }
  }

  // 4. Top up each official category to its exact room count (total = 82 physical rooms)
  const existingRooms = await prisma.room.findMany({
    where: { branchId: gombe.id },
    select: { roomNumber: true, categoryId: true },
  });
  const usedRoomNumbers = new Set(existingRooms.map((r) => r.roomNumber));

  const roomsToCreate: Array<{
    branchId: string;
    categoryId: string;
    roomNumber: string;
    floor: string;
    status: 'AVAILABLE';
  }> = [];

  for (const spec of GOMBE_TARGET_CATEGORIES) {
    const catId = catBySlug.get(spec.slug)!;
    const existingCount = existingRooms.filter((r) => r.categoryId === catId).length;
    const needed = Math.max(0, spec.roomCount - existingCount);
    let seq = 1;
    for (let i = 0; i < needed; i++) {
      let candidate = `${spec.roomPrefix}-${String(seq).padStart(2, '0')}`;
      while (usedRoomNumbers.has(candidate)) {
        seq++;
        candidate = `${spec.roomPrefix}-${String(seq).padStart(2, '0')}`;
      }
      usedRoomNumbers.add(candidate);
      seq++;
      roomsToCreate.push({
        branchId: gombe.id,
        categoryId: catId,
        roomNumber: candidate,
        floor: spec.floorLabel,
        status: 'AVAILABLE',
      });
    }
  }

  if (roomsToCreate.length > 0) {
    await prisma.room.createMany({
      data: roomsToCreate,
      skipDuplicates: true,
    });
  }

  // Update Gombe description to reflect 82 rooms
  await prisma.branch.update({
    where: { id: gombe.id },
    data: {
      description:
        'Premier hospitality destination in Gombe State featuring 82 well-appointed rooms across Single, Exclusive, Executive, Ambassadorial, and Presidential categories.',
    },
  });

  await prisma.siteSetting.upsert({
    where: { key: GOMBE_SYNC_SETTING_KEY },
    update: { value: 'done' },
    create: { key: GOMBE_SYNC_SETTING_KEY, value: 'done' },
  });

  const finalRoomCount = await prisma.room.count({ where: { branchId: gombe.id } });
  console.log(`[OpsBootstrap] Gombe Branch inventory synced cleanly: ${finalRoomCount} total rooms.`);
}

const GOMBE_TRIM_SETTING_KEY = 'gombe_presidential_trim_82_v1';

/**
 * One-time safe trim: if Gombe Presidential Suite has more than 3 rooms (e.g. 6 carried over from legacy Signature),
 * remove excess unbooked AVAILABLE rooms (preferring newly generated PRS-* rooms) so Gombe totals exactly 82 rooms.
 */
async function trimGombePresidentialToExact82Once(): Promise<void> {
  const alreadyTrimmed = await prisma.siteSetting.findUnique({
    where: { key: GOMBE_TRIM_SETTING_KEY },
  });
  if (alreadyTrimmed?.value === 'done') {
    return;
  }

  const gombe = await prisma.branch.findUnique({
    where: { slug: 'gombe' },
    select: { id: true },
  });
  if (!gombe) return;

  const presCat = await prisma.roomCategory.findUnique({
    where: {
      branchId_slug: {
        branchId: gombe.id,
        slug: 'presidential-suite',
      },
    },
  });
  if (!presCat) return;

  const presRooms = await prisma.room.findMany({
    where: { branchId: gombe.id, categoryId: presCat.id },
    include: {
      _count: {
        select: {
          bookings: true,
          housekeepingLogs: true,
          maintenanceRequests: true,
        },
      },
    },
    orderBy: { roomNumber: 'desc' },
  });

  const excess = presRooms.length - 3;
  if (excess > 0) {
    // Only delete rooms that have zero bookings, zero housekeeping logs, zero maintenance requests, and are AVAILABLE
    const removable = presRooms
      .filter(
        (r) =>
          r.status === 'AVAILABLE' &&
          r._count.bookings === 0 &&
          r._count.housekeepingLogs === 0 &&
          r._count.maintenanceRequests === 0
      )
      .slice(0, excess);

    if (removable.length > 0) {
      await prisma.room.deleteMany({
        where: { id: { in: removable.map((r) => r.id) } },
      });
      console.log(
        `[OpsBootstrap] Trimmed ${removable.length} extra Gombe Presidential Suite room(s): ${removable
          .map((r) => r.roomNumber)
          .join(', ')}`
      );
    }
  }

  await prisma.siteSetting.upsert({
    where: { key: GOMBE_TRIM_SETTING_KEY },
    update: { value: 'done' },
    create: { key: GOMBE_TRIM_SETTING_KEY, value: 'done' },
  });

  const finalTotal = await prisma.room.count({ where: { branchId: gombe.id } });
  console.log(`[OpsBootstrap] Gombe Branch verified total rooms: ${finalTotal}`);
}

async function runOpsSchemaBootstrap(): Promise<void> {
  if (!(await isOpsSchemaAlreadyReady())) {
    const candidatePaths = [
      path.resolve(__dirname, '../../prisma/migrations/20261227000001_ops_modules/migration.sql'),
      path.resolve(process.cwd(), 'prisma/migrations/20261227000001_ops_modules/migration.sql'),
      path.resolve(process.cwd(), 'backend/prisma/migrations/20261227000001_ops_modules/migration.sql'),
    ];

    const migrationFile = candidatePaths.find((p) => fs.existsSync(p));
    if (!migrationFile) {
      console.error('[OpsBootstrap] Migration SQL file not found in:', candidatePaths);
      throw new Error('Operational modules migration SQL file is missing.');
    }

    console.log(`[OpsBootstrap] Applying idempotent operational modules schema from ${migrationFile}...`);
    const sql = fs.readFileSync(migrationFile, 'utf8');
    const statements = splitSqlStatements(sql);

    for (const stmt of statements) {
      await prisma.$executeRawUnsafe(stmt);
    }

    console.log(`[OpsBootstrap] Successfully ensured all ${SENTINEL_TABLES.length} operational tables & enums (${statements.length} statements).`);
  }

  await syncGombeInventoryOnce();
  await trimGombePresidentialToExact82Once();
  bootstrapDone = true;
}

/**
 * Ensures all Kitchen, Store, Maintenance, Diesel, Electricity, Notification, and Audit tables
 * exist in the active PostgreSQL database. Fast 1-query no-op once applied; 100% idempotent.
 */
export function ensureOpsSchemaReady(): Promise<void> {
  if (bootstrapDone) {
    return Promise.resolve();
  }
  if (!bootstrapPromise) {
    bootstrapPromise = runOpsSchemaBootstrap().catch((err) => {
      // Allow retry on subsequent requests if transient DB error occurred
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
