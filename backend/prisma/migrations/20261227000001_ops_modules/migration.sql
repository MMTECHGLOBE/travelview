-- =============================================================================
-- REVERSIBLE MIGRATION: Kitchen, Store, Maintenance, Diesel & Electricity Modules
-- Date: 2026-12-27
-- Safe & Idempotent: Preserves 100% of existing tables and records.
-- =============================================================================

-- 1. Extend existing enums safely (PostgreSQL non-destructive)
ALTER TYPE department_key ADD VALUE IF NOT EXISTS 'utilities';

ALTER TYPE staff_role ADD VALUE IF NOT EXISTS 'kitchen_manager';
ALTER TYPE staff_role ADD VALUE IF NOT EXISTS 'waiter';
ALTER TYPE staff_role ADD VALUE IF NOT EXISTS 'store_manager';
ALTER TYPE staff_role ADD VALUE IF NOT EXISTS 'maintenance_supervisor';
ALTER TYPE staff_role ADD VALUE IF NOT EXISTS 'maintenance_technician';
ALTER TYPE staff_role ADD VALUE IF NOT EXISTS 'utilities_manager';

-- 2. New enums
DO $$ BEGIN CREATE TYPE inventory_transaction_type AS ENUM (
  'STOCK_IN', 'KITCHEN_DEDUCTION', 'KITCHEN_REVERSAL', 'DEPARTMENT_ISSUE',
  'MAINTENANCE_ISSUE', 'DAMAGED', 'EXPIRED', 'WASTAGE', 'ADJUSTMENT', 'RECONCILIATION'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE approval_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE kitchen_order_status AS ENUM (
  'PENDING', 'ACCEPTED', 'REJECTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE maintenance_category AS ENUM (
  'AIR_CONDITIONING', 'ELECTRICAL', 'PLUMBING', 'FURNITURE', 'GENERATOR',
  'ELEVATOR', 'KITCHEN_EQUIPMENT', 'BATHROOM', 'PAINTING', 'STRUCTURAL', 'OTHER'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE maintenance_priority AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'EMERGENCY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE maintenance_status AS ENUM (
  'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'VERIFIED', 'REJECTED'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE diesel_transaction_type AS ENUM (
  'PURCHASE', 'CONSUMPTION', 'TANK_DIP_READING', 'ADJUSTMENT'
); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE electricity_meter_type AS ENUM ('GRID', 'GENERATOR_SUBMETER', 'SOLAR');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE utility_bill_status AS ENUM ('UNPAID', 'PARTIAL', 'PAID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. New tables (21 tables)
CREATE TABLE IF NOT EXISTS "store_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "store_suppliers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "phone" VARCHAR(40),
    "email" VARCHAR(160),
    "address" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_suppliers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "inventory_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "sku" VARCHAR(60),
    "unit" VARCHAR(30) NOT NULL,
    "current_stock" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "min_stock_level" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "unit_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "inventory_transactions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "transaction_type" "inventory_transaction_type" NOT NULL,
    "quantity_change" DECIMAL(14,3) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "previous_balance" DECIMAL(14,3) NOT NULL,
    "new_balance" DECIMAL(14,3) NOT NULL,
    "unit_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "supplier_id" UUID,
    "received_date" TIMESTAMPTZ(6),
    "department_name" VARCHAR(120),
    "kitchen_order_id" UUID,
    "maintenance_request_id" UUID,
    "reason" TEXT NOT NULL,
    "performed_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "stock_adjustment_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "requested_quantity_change" DECIMAL(14,3) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "approval_status" NOT NULL DEFAULT 'PENDING',
    "requested_by_id" UUID NOT NULL,
    "reviewed_by_id" UUID,
    "review_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(6),

    CONSTRAINT "stock_adjustment_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "menu_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" VARCHAR(80) NOT NULL DEFAULT 'Main Course',
    "price" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "recipe_ingredients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "menu_item_id" UUID NOT NULL,
    "inventory_item_id" UUID NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,

    CONSTRAINT "recipe_ingredients_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "kitchen_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_number" VARCHAR(40) NOT NULL,
    "branch_id" UUID NOT NULL,
    "room_or_table" VARCHAR(120) NOT NULL,
    "guest_name" VARCHAR(150),
    "notes" TEXT,
    "status" "kitchen_order_status" NOT NULL DEFAULT 'PENDING',
    "total_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "stock_deducted" BOOLEAN NOT NULL DEFAULT false,
    "stock_deducted_at" TIMESTAMPTZ(6),
    "stock_reversed" BOOLEAN NOT NULL DEFAULT false,
    "stock_reversed_at" TIMESTAMPTZ(6),
    "preparation_started_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "cancellation_reason" TEXT,
    "created_by_id" UUID NOT NULL,
    "accepted_by_id" UUID,
    "served_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kitchen_orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "kitchen_order_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "menu_item_id" UUID,
    "item_name" VARCHAR(160) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "kitchen_order_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "food_wastage_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "menu_item_id" UUID,
    "inventory_item_id" UUID,
    "item_name" VARCHAR(160) NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "estimated_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL,
    "deduct_from_store" BOOLEAN NOT NULL DEFAULT false,
    "recorded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_wastage_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "maintenance_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "request_number" VARCHAR(40) NOT NULL,
    "branch_id" UUID NOT NULL,
    "room_id" UUID,
    "facility_area" VARCHAR(150),
    "category" "maintenance_category" NOT NULL DEFAULT 'OTHER',
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "maintenance_priority" NOT NULL DEFAULT 'MEDIUM',
    "status" "maintenance_status" NOT NULL DEFAULT 'PENDING',
    "due_date" TIMESTAMPTZ(6),
    "reported_by_id" UUID NOT NULL,
    "assigned_to_id" UUID,
    "assigned_by_id" UUID,
    "accepted_at" TIMESTAMPTZ(6),
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "verified_by_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "work_performed" TEXT,
    "labor_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "materials_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "before_photos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "after_photos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "maintenance_materials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "maintenance_request_id" UUID NOT NULL,
    "inventory_item_id" UUID,
    "item_name" VARCHAR(160) NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "unit_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "deducted_from_store" BOOLEAN NOT NULL DEFAULT false,
    "recorded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_materials_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "diesel_tanks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "capacity_litres" DECIMAL(12,2) NOT NULL,
    "current_balance_litres" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "low_level_threshold_litres" DECIMAL(12,2) NOT NULL DEFAULT 500,
    "sensor_device_id" VARCHAR(120),
    "last_sensor_reading_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "diesel_tanks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "diesel_generators" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "rated_capacity_kva" INTEGER,
    "expected_litres_per_hour" DECIMAL(8,2),
    "current_meter_hours" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "diesel_generators_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "diesel_transactions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "tank_id" UUID NOT NULL,
    "generator_id" UUID,
    "transaction_type" "diesel_transaction_type" NOT NULL,
    "opening_balance" DECIMAL(12,2) NOT NULL,
    "quantity_litres" DECIMAL(12,2) NOT NULL,
    "closing_balance" DECIMAL(12,2) NOT NULL,
    "supplier_name" VARCHAR(160),
    "invoice_number" VARCHAR(80),
    "price_per_litre" DECIMAL(12,2),
    "total_cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "running_hours" DECIMAL(8,2),
    "meter_reading_before" DECIMAL(12,2),
    "meter_reading_after" DECIMAL(12,2),
    "is_abnormal" BOOLEAN NOT NULL DEFAULT false,
    "abnormal_note" TEXT,
    "notes" TEXT,
    "recorded_by_id" UUID NOT NULL,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "diesel_transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "electricity_meters" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "meter_number" VARCHAR(80) NOT NULL,
    "meter_type" "electricity_meter_type" NOT NULL DEFAULT 'GRID',
    "tariff_per_kwh" DECIMAL(10,2) NOT NULL DEFAULT 200,
    "expected_daily_max_kwh" DECIMAL(10,2),
    "last_reading_kwh" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "electricity_meters_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "electricity_readings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "meter_id" UUID NOT NULL,
    "previous_reading_kwh" DECIMAL(14,2) NOT NULL,
    "current_reading_kwh" DECIMAL(14,2) NOT NULL,
    "units_consumed_kwh" DECIMAL(14,2) NOT NULL,
    "tariff_per_kwh" DECIMAL(10,2) NOT NULL,
    "estimated_cost" DECIMAL(14,2) NOT NULL,
    "is_abnormal" BOOLEAN NOT NULL DEFAULT false,
    "abnormal_note" TEXT,
    "notes" TEXT,
    "reading_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "electricity_readings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "electricity_bills" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "meter_id" UUID,
    "billing_period" VARCHAR(80) NOT NULL,
    "provider_name" VARCHAR(120) NOT NULL,
    "units_billed_kwh" DECIMAL(14,2),
    "bill_amount" DECIMAL(14,2) NOT NULL,
    "amount_paid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "payment_status" "utility_bill_status" NOT NULL DEFAULT 'UNPAID',
    "payment_method" VARCHAR(60),
    "payment_reference" VARCHAR(120),
    "paid_at" TIMESTAMPTZ(6),
    "due_date" TIMESTAMPTZ(6),
    "recorded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "electricity_bills_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "power_outage_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "ended_at" TIMESTAMPTZ(6),
    "duration_minutes" INTEGER,
    "generator_used" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "recorded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "power_outage_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ops_notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID,
    "target_roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "target_user_id" UUID,
    "module" VARCHAR(40) NOT NULL,
    "severity" VARCHAR(20) NOT NULL DEFAULT 'INFO',
    "title" VARCHAR(180) NOT NULL,
    "message" TEXT NOT NULL,
    "entity_type" VARCHAR(60),
    "entity_id" VARCHAR(100),
    "read_by_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ops_notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ops_audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "branch_id" UUID,
    "module" VARCHAR(40) NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "entity_type" VARCHAR(60) NOT NULL,
    "entity_id" VARCHAR(100) NOT NULL,
    "summary" TEXT NOT NULL,
    "before_data" JSONB,
    "after_data" JSONB,
    "performed_by_id" UUID NOT NULL,
    "performed_by_name" VARCHAR(150) NOT NULL,
    "performed_by_role" VARCHAR(60) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ops_audit_logs_pkey" PRIMARY KEY ("id")
);

-- 4. Indexes
CREATE INDEX IF NOT EXISTS "store_categories_branch_id_idx" ON "store_categories"("branch_id");
CREATE UNIQUE INDEX IF NOT EXISTS "store_categories_branch_id_name_key" ON "store_categories"("branch_id", "name");
CREATE INDEX IF NOT EXISTS "store_suppliers_branch_id_idx" ON "store_suppliers"("branch_id");
CREATE INDEX IF NOT EXISTS "inventory_items_branch_id_category_id_idx" ON "inventory_items"("branch_id", "category_id");
CREATE UNIQUE INDEX IF NOT EXISTS "inventory_items_branch_id_name_key" ON "inventory_items"("branch_id", "name");
CREATE INDEX IF NOT EXISTS "inventory_transactions_branch_id_created_at_idx" ON "inventory_transactions"("branch_id", "created_at");
CREATE INDEX IF NOT EXISTS "inventory_transactions_item_id_created_at_idx" ON "inventory_transactions"("item_id", "created_at");
CREATE INDEX IF NOT EXISTS "inventory_transactions_kitchen_order_id_idx" ON "inventory_transactions"("kitchen_order_id");
CREATE INDEX IF NOT EXISTS "inventory_transactions_maintenance_request_id_idx" ON "inventory_transactions"("maintenance_request_id");
CREATE INDEX IF NOT EXISTS "stock_adjustment_requests_branch_id_status_idx" ON "stock_adjustment_requests"("branch_id", "status");
CREATE INDEX IF NOT EXISTS "menu_items_branch_id_idx" ON "menu_items"("branch_id");
CREATE UNIQUE INDEX IF NOT EXISTS "menu_items_branch_id_name_key" ON "menu_items"("branch_id", "name");
CREATE INDEX IF NOT EXISTS "recipe_ingredients_menu_item_id_idx" ON "recipe_ingredients"("menu_item_id");
CREATE UNIQUE INDEX IF NOT EXISTS "recipe_ingredients_menu_item_id_inventory_item_id_key" ON "recipe_ingredients"("menu_item_id", "inventory_item_id");
CREATE UNIQUE INDEX IF NOT EXISTS "kitchen_orders_order_number_key" ON "kitchen_orders"("order_number");
CREATE INDEX IF NOT EXISTS "kitchen_orders_branch_id_status_created_at_idx" ON "kitchen_orders"("branch_id", "status", "created_at");
CREATE INDEX IF NOT EXISTS "kitchen_order_items_order_id_idx" ON "kitchen_order_items"("order_id");
CREATE INDEX IF NOT EXISTS "food_wastage_logs_branch_id_created_at_idx" ON "food_wastage_logs"("branch_id", "created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "maintenance_requests_request_number_key" ON "maintenance_requests"("request_number");
CREATE INDEX IF NOT EXISTS "maintenance_requests_branch_id_status_priority_idx" ON "maintenance_requests"("branch_id", "status", "priority");
CREATE INDEX IF NOT EXISTS "maintenance_requests_room_id_status_idx" ON "maintenance_requests"("room_id", "status");
CREATE INDEX IF NOT EXISTS "maintenance_materials_maintenance_request_id_idx" ON "maintenance_materials"("maintenance_request_id");
CREATE INDEX IF NOT EXISTS "diesel_tanks_branch_id_idx" ON "diesel_tanks"("branch_id");
CREATE UNIQUE INDEX IF NOT EXISTS "diesel_tanks_branch_id_name_key" ON "diesel_tanks"("branch_id", "name");
CREATE INDEX IF NOT EXISTS "diesel_generators_branch_id_idx" ON "diesel_generators"("branch_id");
CREATE UNIQUE INDEX IF NOT EXISTS "diesel_generators_branch_id_name_key" ON "diesel_generators"("branch_id", "name");
CREATE INDEX IF NOT EXISTS "diesel_transactions_branch_id_recorded_at_idx" ON "diesel_transactions"("branch_id", "recorded_at");
CREATE INDEX IF NOT EXISTS "diesel_transactions_tank_id_recorded_at_idx" ON "diesel_transactions"("tank_id", "recorded_at");
CREATE INDEX IF NOT EXISTS "electricity_meters_branch_id_idx" ON "electricity_meters"("branch_id");
CREATE UNIQUE INDEX IF NOT EXISTS "electricity_meters_branch_id_meter_number_key" ON "electricity_meters"("branch_id", "meter_number");
CREATE INDEX IF NOT EXISTS "electricity_readings_branch_id_reading_date_idx" ON "electricity_readings"("branch_id", "reading_date");
CREATE INDEX IF NOT EXISTS "electricity_readings_meter_id_reading_date_idx" ON "electricity_readings"("meter_id", "reading_date");
CREATE INDEX IF NOT EXISTS "electricity_bills_branch_id_created_at_idx" ON "electricity_bills"("branch_id", "created_at");
CREATE INDEX IF NOT EXISTS "power_outage_logs_branch_id_started_at_idx" ON "power_outage_logs"("branch_id", "started_at");
CREATE INDEX IF NOT EXISTS "ops_notifications_branch_id_created_at_idx" ON "ops_notifications"("branch_id", "created_at");
CREATE INDEX IF NOT EXISTS "ops_notifications_module_created_at_idx" ON "ops_notifications"("module", "created_at");
CREATE INDEX IF NOT EXISTS "ops_audit_logs_branch_id_created_at_idx" ON "ops_audit_logs"("branch_id", "created_at");
CREATE INDEX IF NOT EXISTS "ops_audit_logs_module_created_at_idx" ON "ops_audit_logs"("module", "created_at");
CREATE INDEX IF NOT EXISTS "ops_audit_logs_entity_type_entity_id_idx" ON "ops_audit_logs"("entity_type", "entity_id");

-- 5. Foreign keys
DO $$ BEGIN
  ALTER TABLE "store_categories" ADD CONSTRAINT "store_categories_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "store_suppliers" ADD CONSTRAINT "store_suppliers_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "store_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "store_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_kitchen_order_id_fkey" FOREIGN KEY ("kitchen_order_id") REFERENCES "kitchen_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_performed_by_id_fkey" FOREIGN KEY ("performed_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "stock_adjustment_requests" ADD CONSTRAINT "stock_adjustment_requests_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "stock_adjustment_requests" ADD CONSTRAINT "stock_adjustment_requests_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "stock_adjustment_requests" ADD CONSTRAINT "stock_adjustment_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "stock_adjustment_requests" ADD CONSTRAINT "stock_adjustment_requests_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kitchen_orders" ADD CONSTRAINT "kitchen_orders_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kitchen_orders" ADD CONSTRAINT "kitchen_orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kitchen_orders" ADD CONSTRAINT "kitchen_orders_accepted_by_id_fkey" FOREIGN KEY ("accepted_by_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kitchen_orders" ADD CONSTRAINT "kitchen_orders_served_by_id_fkey" FOREIGN KEY ("served_by_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kitchen_order_items" ADD CONSTRAINT "kitchen_order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "kitchen_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "kitchen_order_items" ADD CONSTRAINT "kitchen_order_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "food_wastage_logs" ADD CONSTRAINT "food_wastage_logs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "food_wastage_logs" ADD CONSTRAINT "food_wastage_logs_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "food_wastage_logs" ADD CONSTRAINT "food_wastage_logs_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "food_wastage_logs" ADD CONSTRAINT "food_wastage_logs_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_requests" ADD CONSTRAINT "maintenance_requests_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_materials" ADD CONSTRAINT "maintenance_materials_maintenance_request_id_fkey" FOREIGN KEY ("maintenance_request_id") REFERENCES "maintenance_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_materials" ADD CONSTRAINT "maintenance_materials_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "maintenance_materials" ADD CONSTRAINT "maintenance_materials_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "diesel_tanks" ADD CONSTRAINT "diesel_tanks_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "diesel_generators" ADD CONSTRAINT "diesel_generators_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "diesel_transactions" ADD CONSTRAINT "diesel_transactions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "diesel_transactions" ADD CONSTRAINT "diesel_transactions_tank_id_fkey" FOREIGN KEY ("tank_id") REFERENCES "diesel_tanks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "diesel_transactions" ADD CONSTRAINT "diesel_transactions_generator_id_fkey" FOREIGN KEY ("generator_id") REFERENCES "diesel_generators"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "diesel_transactions" ADD CONSTRAINT "diesel_transactions_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "electricity_meters" ADD CONSTRAINT "electricity_meters_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "electricity_readings" ADD CONSTRAINT "electricity_readings_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "electricity_readings" ADD CONSTRAINT "electricity_readings_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "electricity_readings" ADD CONSTRAINT "electricity_readings_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "electricity_bills" ADD CONSTRAINT "electricity_bills_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "electricity_bills" ADD CONSTRAINT "electricity_bills_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "electricity_meters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "electricity_bills" ADD CONSTRAINT "electricity_bills_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "power_outage_logs" ADD CONSTRAINT "power_outage_logs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "power_outage_logs" ADD CONSTRAINT "power_outage_logs_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "ops_notifications" ADD CONSTRAINT "ops_notifications_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "ops_audit_logs" ADD CONSTRAINT "ops_audit_logs_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "ops_audit_logs" ADD CONSTRAINT "ops_audit_logs_performed_by_id_fkey" FOREIGN KEY ("performed_by_id") REFERENCES "staff_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- =============================================================================
-- ROLLBACK / DOWN MIGRATION (Run manually if reversing this module release)
-- =============================================================================
-- DROP TABLE IF EXISTS ops_audit_logs CASCADE;
-- DROP TABLE IF EXISTS ops_notifications CASCADE;
-- DROP TABLE IF EXISTS power_outage_logs CASCADE;
-- DROP TABLE IF EXISTS electricity_bills CASCADE;
-- DROP TABLE IF EXISTS electricity_readings CASCADE;
-- DROP TABLE IF EXISTS electricity_meters CASCADE;
-- DROP TABLE IF EXISTS diesel_transactions CASCADE;
-- DROP TABLE IF EXISTS diesel_generators CASCADE;
-- DROP TABLE IF EXISTS diesel_tanks CASCADE;
-- DROP TABLE IF EXISTS maintenance_materials CASCADE;
-- DROP TABLE IF EXISTS maintenance_requests CASCADE;
-- DROP TABLE IF EXISTS food_wastage_logs CASCADE;
-- DROP TABLE IF EXISTS kitchen_order_items CASCADE;
-- DROP TABLE IF EXISTS kitchen_orders CASCADE;
-- DROP TABLE IF EXISTS recipe_ingredients CASCADE;
-- DROP TABLE IF EXISTS menu_items CASCADE;
-- DROP TABLE IF EXISTS stock_adjustment_requests CASCADE;
-- DROP TABLE IF EXISTS inventory_transactions CASCADE;
-- DROP TABLE IF EXISTS inventory_items CASCADE;
-- DROP TABLE IF EXISTS store_suppliers CASCADE;
-- DROP TABLE IF EXISTS store_categories CASCADE;
-- DROP TYPE IF EXISTS utility_bill_status;
-- DROP TYPE IF EXISTS electricity_meter_type;
-- DROP TYPE IF EXISTS diesel_transaction_type;
-- DROP TYPE IF EXISTS maintenance_status;
-- DROP TYPE IF EXISTS maintenance_priority;
-- DROP TYPE IF EXISTS maintenance_category;
-- DROP TYPE IF EXISTS kitchen_order_status;
-- DROP TYPE IF EXISTS approval_status;
-- DROP TYPE IF EXISTS inventory_transaction_type;
