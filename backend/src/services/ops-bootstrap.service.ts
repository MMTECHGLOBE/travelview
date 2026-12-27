import fs from 'fs';
import path from 'path';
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

async function runOpsSchemaBootstrap(): Promise<void> {
  if (await isOpsSchemaAlreadyReady()) {
    bootstrapDone = true;
    return;
  }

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

  bootstrapDone = true;
  console.log(`[OpsBootstrap] Successfully ensured all ${SENTINEL_TABLES.length} operational tables & enums (${statements.length} statements).`);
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
