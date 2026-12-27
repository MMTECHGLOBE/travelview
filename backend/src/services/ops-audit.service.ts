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

export async function recordAuditLog(
  db: DbClient,
  params: {
    branchId?: string | null;
    module: 'KITCHEN' | 'STORE' | 'MAINTENANCE' | 'DIESEL' | 'ELECTRICITY' | 'ROOMS' | 'SYSTEM';
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    beforeData?: unknown;
    afterData?: unknown;
    staff: { id: string; fullName: string; role: string };
  }
): Promise<void> {
  await db.auditLog.create({
    data: {
      branchId: params.branchId ?? null,
      module: params.module,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      beforeData: params.beforeData !== undefined ? (params.beforeData as Prisma.InputJsonValue) : undefined,
      afterData: params.afterData !== undefined ? (params.afterData as Prisma.InputJsonValue) : undefined,
      performedById: params.staff.id,
      performedByName: params.staff.fullName,
      performedByRole: params.staff.role,
    },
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
