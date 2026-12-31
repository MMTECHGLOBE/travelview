-- =============================================================================
-- SPRINT 1: Schema Hygiene, Maintenance Role, Immutable AuditLog & Manager PIN
-- =============================================================================

-- 1. Add `maintenance` role to `staff_role` enum (idempotent for PostgreSQL)
DO $$ BEGIN
  ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'maintenance';
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Add hashed Manager PIN column to `staff_profiles` (never exposed via API)
ALTER TABLE "staff_profiles"
  ADD COLUMN IF NOT EXISTS "manager_pin_hash" TEXT;

-- 3. Add structured `metadata` JSONB column to `ops_audit_logs`
ALTER TABLE "ops_audit_logs"
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;

-- 4. Add Sprint 1 query & audit indexes on `ops_audit_logs`
CREATE INDEX IF NOT EXISTS "ops_audit_logs_action_idx" ON "ops_audit_logs"("action");
CREATE INDEX IF NOT EXISTS "ops_audit_logs_entity_id_idx" ON "ops_audit_logs"("entity_id");
CREATE INDEX IF NOT EXISTS "ops_audit_logs_performed_by_id_idx" ON "ops_audit_logs"("performed_by_id");
CREATE INDEX IF NOT EXISTS "ops_audit_logs_created_at_idx" ON "ops_audit_logs"("created_at");
