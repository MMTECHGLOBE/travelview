import dotenv from 'dotenv';
import path from 'path';
import { PrismaClient, DepartmentKey, RoomStatus } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const prisma = new PrismaClient();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPER_ADMIN_EMAIL = (process.env.SEED_SUPER_ADMIN_EMAIL || 'talbashtech@gmail.com').trim().toLowerCase();
const SUPER_ADMIN_PASSWORD = process.env.SEED_SUPER_ADMIN_PASSWORD || '00000';

interface SeedDepartment {
  name: string;
  departmentKey: DepartmentKey;
}

interface SeedCategory {
  name: string;
  slug: string;
  description: string;
  basePricePerNight: number;
  maxGuests: number;
  amenities: string[];
  images: string[];
  roomCount: number;
  floorPrefix: string;
  floorLabel: string;
}

const DAMATURU_DEPARTMENTS: SeedDepartment[] = [
  { name: 'Admin', departmentKey: 'admin' },
  { name: 'Front Desk', departmentKey: 'front_desk' },
  { name: 'Procurement (Store)', departmentKey: 'procurement' },
  { name: 'Kitchen', departmentKey: 'kitchen' },
  { name: 'Food & Beverages', departmentKey: 'food_and_beverage' },
  { name: 'Housekeeping (Laundry)', departmentKey: 'housekeeping' },
  { name: 'Maintenance', departmentKey: 'maintenance' },
  { name: 'Accounts', departmentKey: 'accounts' },
];

const DAMATURU_CATEGORIES: SeedCategory[] = [
  {
    name: 'Economy',
    slug: 'economy',
    description: 'Comfortable, well-appointed room tailored for smart travelers seeking quiet rest, reliable power, and warm hospitality.',
    basePricePerNight: 35000,
    maxGuests: 2,
    amenities: ['Queen Bed', 'Air Conditioning', 'High-Speed Wi-Fi', 'Smart TV', '24/7 Power Supply', 'En-Suite Bath'],
    images: ['https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1200&q=80'],
    roomCount: 11,
    floorPrefix: '1',
    floorLabel: 'Floor 1',
  },
  {
    name: 'Economy Plus',
    slug: 'economy-plus',
    description: 'Expanded economy accommodation offering extra workspace, enhanced bedding, and courtyard views.',
    basePricePerNight: 45000,
    maxGuests: 2,
    amenities: ['Queen Bed', 'Work Desk', 'Air Conditioning', 'High-Speed Wi-Fi', 'Smart TV', 'Mini Fridge'],
    images: ['https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1200&q=80'],
    roomCount: 6,
    floorPrefix: '1',
    floorLabel: 'Floor 1',
  },
  {
    name: 'Pilot',
    slug: 'pilot',
    description: 'Dedicated quiet-zone retreat engineered for aviation crews and early-departure executives with blackout drapes.',
    basePricePerNight: 55000,
    maxGuests: 2,
    amenities: ['King Bed', 'Blackout Drapes', 'Soundproofing', 'Workstation', 'High-Speed Wi-Fi', 'Coffee & Tea Tray'],
    images: ['https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=80'],
    roomCount: 2,
    floorPrefix: '2',
    floorLabel: 'Floor 2',
  },
  {
    name: 'Host',
    slug: 'host',
    description: 'Inviting hospitality room featuring an intimate seating area for informal meetings and extended comfort.',
    basePricePerNight: 65000,
    maxGuests: 2,
    amenities: ['King Bed', 'Lounge Seating', 'High-Speed Wi-Fi', 'Smart TV', 'In-Room Safe', 'Complimentary Breakfast'],
    images: ['https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80'],
    roomCount: 2,
    floorPrefix: '2',
    floorLabel: 'Floor 2',
  },
  {
    name: 'Business Class',
    slug: 'business-class',
    description: 'Executive-grade suite crafted for NGO leaders, government officials, and corporate guests with ergonomic desk and fast fiber.',
    basePricePerNight: 85000,
    maxGuests: 2,
    amenities: ['Plush King Bed', 'Executive Work Desk', 'Fiber Wi-Fi', 'Smart Climate Control', 'Mini-Bar', 'Complimentary Breakfast'],
    images: ['https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80'],
    roomCount: 13,
    floorPrefix: '2',
    floorLabel: 'Floor 2',
  },
  {
    name: 'Luxury',
    slug: 'luxury',
    description: 'Generously proportioned luxury suite featuring marble bath finishes, separate sitting lounge, and VIP room service.',
    basePricePerNight: 120000,
    maxGuests: 3,
    amenities: ['King Bed', 'Private Living Area', 'Marble Bathroom', 'Balcony', 'Espresso Station', 'VIP Room Service'],
    images: ['https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80'],
    roomCount: 2,
    floorPrefix: '3',
    floorLabel: 'Floor 3',
  },
  {
    name: 'First Class',
    slug: 'first-class',
    description: 'Elevated multi-space suite designed for dignitaries and discerning guests demanding privacy, elegance, and priority concierge.',
    basePricePerNight: 165000,
    maxGuests: 3,
    amenities: ['Master King Suite', 'Dining Corner', 'Rain Shower & Bathtub', 'Priority Concierge', 'Fiber Wi-Fi', 'Airport Pickup Option'],
    images: ['https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1200&q=80'],
    roomCount: 6,
    floorPrefix: '3',
    floorLabel: 'Floor 3',
  },
  {
    name: 'Signature',
    slug: 'signature',
    description: 'Our flagship presidential-tier accommodation offering panoramic views, private lounge, bespoke dining, and dedicated butler attention.',
    basePricePerNight: 250000,
    maxGuests: 4,
    amenities: ['Master King Bedroom', 'Executive Lounge & Dining', 'Jacuzzi Tub', '24/7 Butler Service', 'Panoramic View', 'VIP Security Escort Coordination'],
    images: ['https://images.unsplash.com/photo-1591088398332-8a7791972843?auto=format&fit=crop&w=1200&q=80'],
    roomCount: 5,
    floorPrefix: '4',
    floorLabel: 'Floor 4 (VIP Wing)',
  },
];

const GOMBE_DEPARTMENTS: SeedDepartment[] = [
  { name: 'Branch Manager (Admin)', departmentKey: 'admin' },
  { name: 'Front Desk', departmentKey: 'front_desk' },
  { name: 'Housekeeping (Laundry)', departmentKey: 'housekeeping' },
  { name: 'Kitchen', departmentKey: 'kitchen' },
  { name: 'Food & Beverages', departmentKey: 'food_and_beverage' },
  { name: 'Procurement (Store)', departmentKey: 'procurement' },
  { name: 'Maintenance', departmentKey: 'maintenance' },
  { name: 'Finance (Accounts)', departmentKey: 'accounts' },
  { name: 'Utilities (Diesel & Power)', departmentKey: 'utilities' },
];

const GOMBE_CATEGORIES: SeedCategory[] = [
  {
    name: 'Single Room',
    slug: 'single-room',
    description: 'Clean, comfortable single room in Gombe with air conditioning, fast Wi-Fi, and 24/7 power supply.',
    basePricePerNight: 26875,
    maxGuests: 2,
    amenities: ['Single/Queen Bed', 'Air Conditioning', 'High-Speed Wi-Fi', 'Smart TV', '24/7 Power Supply'],
    images: ['/experience-story.jpg'],
    roomCount: 27,
    floorPrefix: '1',
    floorLabel: 'Floor 1',
  },
  {
    name: 'Old Exclusive Rooms',
    slug: 'old-exclusive-rooms',
    description: 'Classic spacious exclusive room offering reliable comfort, work space, and full hotel service.',
    basePricePerNight: 60000,
    maxGuests: 2,
    amenities: ['King Bed', 'Air Conditioning', 'Work Desk', 'High-Speed Wi-Fi', 'Smart TV', '24/7 Power Supply'],
    images: ['/experience-story.jpg'],
    roomCount: 10,
    floorPrefix: '2',
    floorLabel: 'Floor 2',
  },
  {
    name: 'New Exclusive Rooms',
    slug: 'new-exclusive-rooms',
    description: 'Newly upgraded modern exclusive room with refined finishes, king bed, and executive amenities.',
    basePricePerNight: 60000,
    maxGuests: 2,
    amenities: ['King Bed', 'Modern En-Suite Bath', 'Air Conditioning', 'Smart TV', 'High-Speed Wi-Fi', 'Mini Fridge'],
    images: ['/experience-story.jpg'],
    roomCount: 34,
    floorPrefix: '3',
    floorLabel: 'Floor 3',
  },
  {
    name: 'Executive Suites',
    slug: 'executive-suites',
    description: 'Spacious executive suite with sitting area, work desk, and premium hospitality for business travelers.',
    basePricePerNight: 80000,
    maxGuests: 3,
    amenities: ['King Bed', 'Sitting Lounge', 'Executive Desk', 'High-Speed Wi-Fi', 'Mini-Bar', '24/7 Room Service'],
    images: ['/experience-story.jpg'],
    roomCount: 6,
    floorPrefix: '4',
    floorLabel: 'Floor 4',
  },
  {
    name: 'Ambassadorial Suite',
    slug: 'ambassadorial-suite',
    description: 'Distinguished VIP suite with private lounge area and attentive hospitality for senior guests.',
    basePricePerNight: 60000,
    maxGuests: 3,
    amenities: ['Master King Bed', 'Private Lounge', 'Air Conditioning', 'Smart TV', 'VIP Hospitality'],
    images: ['/experience-story.jpg'],
    roomCount: 2,
    floorPrefix: '5',
    floorLabel: 'Floor 5 (VIP)',
  },
  {
    name: 'Presidential Suite',
    slug: 'presidential-suite',
    description: 'Flagship top-floor Presidential Suite with expansive living area, dining space, and dedicated VIP care.',
    basePricePerNight: 150000,
    maxGuests: 4,
    amenities: ['Master King Suite', 'Private Living & Dining', 'Luxury Bath', 'Priority Concierge', '24/7 VIP Service'],
    images: ['/experience-story.jpg'],
    roomCount: 3,
    floorPrefix: '6',
    floorLabel: 'Floor 6 (Presidential)',
  },
];

async function seedSuperAdmin(): Promise<void> {
  console.log(`\n[Seed] Provisioning Corporate Super Admin (${SUPER_ADMIN_EMAIL})...`);

  let authUserId: string | undefined;

  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: listData, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    if (listErr) {
      throw new Error(`Failed to list Supabase auth users: ${listErr.message}`);
    }

    authUserId = listData.users.find(
      (u) => (u.email || '').toLowerCase() === SUPER_ADMIN_EMAIL
    )?.id;

    if (!authUserId) {
      let createResult = await supabaseAdmin.auth.admin.createUser({
        email: SUPER_ADMIN_EMAIL,
        password: SUPER_ADMIN_PASSWORD,
        email_confirm: true,
        user_metadata: {
          full_name: 'Corporate Super Admin',
          role: 'super_admin',
        },
      });

      if (
        createResult.error &&
        SUPER_ADMIN_PASSWORD.length < 6 &&
        createResult.error.message.toLowerCase().includes('password')
      ) {
        const fallbackPassword = `${SUPER_ADMIN_PASSWORD}0`.padEnd(6, '0');
        console.warn(
          `[Seed] Supabase Auth rejected ${SUPER_ADMIN_PASSWORD.length}-char password ("${createResult.error.message}"). ` +
            `Retrying with 6-char fallback "${fallbackPassword}".`
        );
        createResult = await supabaseAdmin.auth.admin.createUser({
          email: SUPER_ADMIN_EMAIL,
          password: fallbackPassword,
          email_confirm: true,
          user_metadata: {
            full_name: 'Corporate Super Admin',
            role: 'super_admin',
          },
        });
      }

      if (createResult.error || !createResult.data.user) {
        throw new Error(
          `Failed to create Super Admin in Supabase Auth: ${createResult.error?.message || 'Unknown error'}`
        );
      }

      authUserId = createResult.data.user.id;
      console.log(`[Seed] Created Supabase Auth user for ${SUPER_ADMIN_EMAIL} (${authUserId})`);
    } else {
      console.log(`[Seed] Found existing Supabase Auth user for ${SUPER_ADMIN_EMAIL} (${authUserId})`);
    }
  } else {
    // Fallback: link directly to existing auth.users row in Supabase PostgreSQL
    const rows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id::text AS id FROM auth.users WHERE lower(email) = lower(${SUPER_ADMIN_EMAIL}) LIMIT 1
    `;
    authUserId = rows[0]?.id;
    if (!authUserId) {
      console.warn(
        '[Seed] WARNING: SUPABASE_SERVICE_ROLE_KEY is missing and no existing auth.users record was found. ' +
          'Set SUPABASE_SERVICE_ROLE_KEY to auto-create the Super Admin auth user.'
      );
      return;
    }
    console.log(`[Seed] Linked existing Supabase auth.users record for ${SUPER_ADMIN_EMAIL} (${authUserId})`);
  }

  // 2. Upsert into PostgreSQL staff_profiles (Authorization Source of Truth)
  await prisma.staffProfile.upsert({
    where: { email: SUPER_ADMIN_EMAIL },
    update: {
      id: authUserId,
      role: 'super_admin',
      branchId: null,
      departmentId: null,
      isActive: true,
    },
    create: {
      id: authUserId,
      email: SUPER_ADMIN_EMAIL,
      fullName: 'Corporate Super Admin (Abuja HQ)',
      phone: '+234 906 868 6675',
      role: 'super_admin',
      branchId: null,
      departmentId: null,
      isActive: true,
    },
  });

  console.log(`[Seed] Upserted staff_profiles super_admin record for ${SUPER_ADMIN_EMAIL}`);
}

async function seedBranchWithDepartmentsAndInventory(params: {
  name: string;
  slug: string;
  state: string;
  address: string;
  phone: string;
  email: string;
  description: string;
  heroImage: string;
  departments: SeedDepartment[];
  categories: SeedCategory[];
}): Promise<void> {
  console.log(`\n[Seed] Seeding branch: ${params.name} (${params.slug})...`);

  const branch = await prisma.branch.upsert({
    where: { slug: params.slug },
    update: {
      name: params.name,
      state: params.state,
      address: params.address,
      phone: params.phone,
      email: params.email,
      description: params.description,
      heroImage: params.heroImage,
      isActive: true,
    },
    create: {
      name: params.name,
      slug: params.slug,
      state: params.state,
      address: params.address,
      phone: params.phone,
      email: params.email,
      description: params.description,
      heroImage: params.heroImage,
      galleryImages: [params.heroImage],
      policies: {
        checkInTime: '14:00',
        checkOutTime: '12:00',
        allowPayAtHotel: true,
        freeCancellationHours: 24,
        cancellationPolicy: 'Free cancellation up to 24 hours before check-in.',
        childPolicy: 'Children under 12 stay free with existing bedding.',
        petPolicy: 'Pets are not permitted on hotel premises.',
        smokingPolicy: 'All suites are strictly non-smoking; designated outdoor lounges available.',
      },
      isActive: true,
    },
  });

  // Seed departments
  for (const dept of params.departments) {
    await prisma.branchDepartment.upsert({
      where: {
        branchId_departmentKey: {
          branchId: branch.id,
          departmentKey: dept.departmentKey,
        },
      },
      update: { name: dept.name, isActive: true },
      create: {
        branchId: branch.id,
        name: dept.name,
        departmentKey: dept.departmentKey,
        isActive: true,
      },
    });
  }
  console.log(`[Seed]   -> ${params.departments.length} departments synced.`);

  // Seed categories & physical rooms with deterministic, collision-free room numbers per floor
  const floorCounters: Record<string, number> = {};
  let totalRoomsCreated = 0;

  for (const cat of params.categories) {
    const category = await prisma.roomCategory.upsert({
      where: {
        branchId_slug: {
          branchId: branch.id,
          slug: cat.slug,
        },
      },
      update: {
        name: cat.name,
        description: cat.description,
        basePricePerNight: cat.basePricePerNight,
        maxGuests: cat.maxGuests,
        amenities: cat.amenities,
        images: cat.images,
        isActive: true,
      },
      create: {
        branchId: branch.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        basePricePerNight: cat.basePricePerNight,
        maxGuests: cat.maxGuests,
        amenities: cat.amenities,
        images: cat.images,
        isActive: true,
      },
    });

    if (!floorCounters[cat.floorPrefix]) {
      floorCounters[cat.floorPrefix] = 1;
    }

    for (let i = 0; i < cat.roomCount; i++) {
      const seq = floorCounters[cat.floorPrefix]++;
      const roomNumber = `${cat.floorPrefix}${String(seq).padStart(2, '0')}`;

      await prisma.room.upsert({
        where: {
          branchId_roomNumber: {
            branchId: branch.id,
            roomNumber,
          },
        },
        update: {
          categoryId: category.id,
          floor: cat.floorLabel,
        },
        create: {
          branchId: branch.id,
          categoryId: category.id,
          roomNumber,
          floor: cat.floorLabel,
          status: RoomStatus.AVAILABLE,
        },
      });
      totalRoomsCreated++;
    }
  }

  console.log(
    `[Seed]   -> ${params.categories.length} room categories and ${totalRoomsCreated} physical rooms synced.`
  );
}

async function main() {
  console.log('=================================================================');
  console.log(' TRAVEL VIEW HOTEL MULTI-BRANCH HOSPITALITY PLATFORM - PHASE 1 SEEDER');
  console.log('=================================================================');

  await seedSuperAdmin();

  await seedBranchWithDepartmentsAndInventory({
    name: 'Damaturu Branch',
    slug: 'damaturu',
    state: 'Yobe State',
    address: 'Travel View Hotel, Maiduguri Road, Damaturu, Yobe State, Nigeria',
    phone: '+234 906 868 6675',
    email: 'damaturu@travelviewhotel.com',
    description:
      'Flagship full-service luxury hotel in Damaturu featuring 47 refined rooms across 8 signature categories, gourmet dining, 24/7 uninterrupted power, and diplomatic-grade security.',
    heroImage: '/hero-main.jpg',
    departments: DAMATURU_DEPARTMENTS,
    categories: DAMATURU_CATEGORIES,
  });

  await seedBranchWithDepartmentsAndInventory({
    name: 'Gombe Branch',
    slug: 'gombe',
    state: 'Gombe State',
    address: 'Travel View Hotel, Bauchi-Gombe Expressway, GRA, Gombe State, Nigeria',
    phone: '+234 809 440 2211',
    email: 'gombe@travelviewhotel.com',
    description:
      'Premier hospitality destination in Gombe State featuring 82 well-appointed rooms across Single, Exclusive, Executive, Ambassadorial, and Presidential categories.',
    heroImage: '/experience-story.jpg',
    departments: GOMBE_DEPARTMENTS,
    categories: GOMBE_CATEGORIES,
  });

  console.log('\n[Seed] All Phase 1 seed records completed successfully!');
}

main()
  .catch((err) => {
    console.error('[Seed] Fatal error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
