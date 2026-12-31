import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

type DbClient = Prisma.TransactionClient | typeof prisma;

export const DEFAULT_STORE_CATEGORIES = [
  'Food ingredients',
  'Meat and poultry',
  'Vegetables and groceries',
  'Beverages',
  'Cleaning materials',
  'Toiletries',
  'Maintenance materials',
  'Electrical materials',
  'Plumbing materials',
  'General supplies',
] as const;

export async function ensureDefaultStoreCategories(
  db: DbClient,
  branchId: string
): Promise<void> {
  const existing = await db.storeCategory.findMany({
    where: { branchId },
    select: { name: true },
  });
  const existingSet = new Set(existing.map((c) => c.name.toLowerCase()));
  const missing = DEFAULT_STORE_CATEGORIES.filter((name) => !existingSet.has(name.toLowerCase()));

  if (missing.length > 0) {
    await db.storeCategory.createMany({
      data: missing.map((name) => ({ branchId, name, isActive: true })),
      skipDuplicates: true,
    });
  }
}

export type AuditModule =
  | 'KITCHEN'
  | 'STORE'
  | 'MAINTENANCE'
  | 'DIESEL'
  | 'ELECTRICITY'
  | 'ROOMS'
  | 'AUTH'
  | 'SECURITY'
  | 'SYSTEM';

/**
 * Sprint 1 canonical immutable AuditLog writer.
 * Accepts either the main `prisma` client or a `prisma.$transaction` client (`tx`)
 * so audit entries are committed atomically alongside operational mutations.
 */
export async function logAudit(
  txOrPrisma: DbClient,
  params: {
    userId: string;
    branchId?: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown> | Prisma.InputJsonValue | null;
    module?: AuditModule;
    summary?: string;
    beforeData?: unknown;
    afterData?: unknown;
    userName?: string;
    userRole?: string;
  }
): Promise<void> {
  let performedByName = params.userName;
  let performedByRole = params.userRole;

  if (!performedByName || !performedByRole) {
    const actor = await txOrPrisma.staffProfile.findUnique({
      where: { id: params.userId },
      select: { fullName: true, role: true },
    });
    performedByName = performedByName ?? actor?.fullName ?? 'Unknown Staff';
    performedByRole = performedByRole ?? actor?.role ?? 'unknown';
  }

  const summary =
    params.summary ??
    `${performedByName} performed ${params.action} on ${params.entityType} (${params.entityId})`;

  await txOrPrisma.auditLog.create({
    data: {
      branchId: params.branchId ?? null,
      module: params.module ?? 'SYSTEM',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary,
      metadata:
        params.metadata !== undefined && params.metadata !== null
          ? (params.metadata as Prisma.InputJsonValue)
          : undefined,
      beforeData:
        params.beforeData !== undefined ? (params.beforeData as Prisma.InputJsonValue) : undefined,
      afterData:
        params.afterData !== undefined ? (params.afterData as Prisma.InputJsonValue) : undefined,
      performedById: params.userId,
      performedByName,
      performedByRole,
    },
  });
}

export async function recordAuditLog(
  db: DbClient,
  params: {
    branchId?: string | null;
    module: AuditModule;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    beforeData?: unknown;
    afterData?: unknown;
    metadata?: Record<string, unknown> | Prisma.InputJsonValue | null;
    staff: { id: string; fullName: string; role: string };
  }
): Promise<void> {
  await logAudit(db, {
    userId: params.staff.id,
    userName: params.staff.fullName,
    userRole: params.staff.role,
    branchId: params.branchId ?? null,
    module: params.module,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    summary: params.summary,
    metadata: params.metadata ?? null,
    beforeData: params.beforeData,
    afterData: params.afterData,
  });
}

export async function createOpsNotification(
  db: DbClient,
  params: {
    branchId?: string | null;
    targetRoles: string[];
    targetUserId?: string | null;
    module: 'KITCHEN' | 'STORE' | 'MAINTENANCE' | 'DIESEL' | 'ELECTRICITY' | 'SYSTEM';
    severity?: 'INFO' | 'WARNING' | 'ALERT';
    title: string;
    message: string;
    entityType?: string;
    entityId?: string;
  }
): Promise<void> {
  await db.opsNotification.create({
    data: {
      branchId: params.branchId ?? null,
      targetRoles: params.targetRoles,
      targetUserId: params.targetUserId ?? null,
      module: params.module,
      severity: params.severity ?? 'INFO',
      title: params.title,
      message: params.message,
      entityType: params.entityType ?? null,
      entityId: params.entityId ?? null,
    },
  });
}
