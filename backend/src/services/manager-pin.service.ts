import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { StaffRole } from '@travelview/shared';
import { prisma } from '../config/prisma';
import { BadRequestError, ForbiddenError } from '../utils/errors';

type DbClient = Prisma.TransactionClient | typeof prisma;

export const DEFAULT_MANAGER_PIN_ROLES: StaffRole[] = ['branch_manager', 'super_admin'];
export const MANAGER_PIN_REGEX = /^\d{4,6}$/;

export function validatePinFormat(pin: string): void {
  if (!MANAGER_PIN_REGEX.test(pin)) {
    throw new BadRequestError('Manager PIN must be 4 to 6 numeric digits.', 'INVALID_PIN_FORMAT');
  }
}

export async function setManagerPin(params: {
  staffId: string;
  pin: string;
  db?: DbClient;
}): Promise<void> {
  validatePinFormat(params.pin);
  const db = params.db ?? prisma;
  const managerPinHash = await bcrypt.hash(params.pin, 10);

  await db.staffProfile.update({
    where: { id: params.staffId },
    data: { managerPinHash },
  });
}

export interface VerifiedManagerResult {
  verified: true;
  managerId: string;
  managerName: string;
  managerRole: StaffRole;
}

/**
 * Reusable Manager PIN verification helper for Sprint 1–4 transactional routes.
 * Checks active managers/admins authorized for `branchId` (matching `branchId` or `super_admin`).
 * Throws `403 INVALID_MANAGER_PIN` if no matching PIN hash is found.
 */
export async function verifyManagerPin(params: {
  pin: string;
  branchId?: string | null;
  requiredRoles?: StaffRole[];
  db?: DbClient;
}): Promise<VerifiedManagerResult> {
  const { pin, branchId = null, requiredRoles = DEFAULT_MANAGER_PIN_ROLES } = params;
  const db = params.db ?? prisma;

  if (!MANAGER_PIN_REGEX.test(pin)) {
    throw new ForbiddenError('Invalid Manager PIN.', 'INVALID_MANAGER_PIN');
  }

  const branchScopeConditions: Prisma.StaffProfileWhereInput[] = [];
  if (requiredRoles.includes('super_admin')) {
    branchScopeConditions.push({ role: 'super_admin' });
  }
  const branchScopedRoles = requiredRoles.filter((r) => r !== 'super_admin');
  if (branchScopedRoles.length > 0 && branchId) {
    branchScopeConditions.push({
      role: { in: branchScopedRoles },
      branchId,
    });
  } else if (branchScopedRoles.length > 0 && !branchId) {
    branchScopeConditions.push({
      role: { in: branchScopedRoles },
    });
  }

  if (branchScopeConditions.length === 0) {
    throw new ForbiddenError('No authorized manager roles configured for PIN verification.', 'INVALID_MANAGER_PIN');
  }

  const candidates = await db.staffProfile.findMany({
    where: {
      isActive: true,
      managerPinHash: { not: null },
      OR: branchScopeConditions,
    },
    select: {
      id: true,
      fullName: true,
      role: true,
      managerPinHash: true,
    },
  });

  for (const candidate of candidates) {
    if (!candidate.managerPinHash) continue;
    const isMatch = await bcrypt.compare(pin, candidate.managerPinHash);
    if (isMatch) {
      return {
        verified: true,
        managerId: candidate.id,
        managerName: candidate.fullName,
        managerRole: candidate.role as StaffRole,
      };
    }
  }

  throw new ForbiddenError('Invalid Manager PIN.', 'INVALID_MANAGER_PIN');
}
