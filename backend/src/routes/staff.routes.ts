import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import {
  canInviteRole,
  inviteStaffSchema,
  isCorporateRole,
  ROLE_LABELS,
  ROLE_TO_DEPARTMENT_KEY,
  StaffRole,
  updateStaffRoleSchema,
  updateStaffStatusSchema,
  uuidSchema,
} from '@travelview/shared';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { notificationService } from '../services/notifications';
import {
  authenticateJwt,
  attachStaffProfile,
  enforceBranchScope,
  requireRole,
  requireStaff,
} from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { createRateLimiter } from '../middleware/rate-limit.middleware';
import { successResponse } from '../utils/api-response';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors';

export const staffRouter = Router();

const inviteRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 30,
});

const idParamSchema = z.object({
  id: uuidSchema,
});

/**
 * GET /api/staff
 * Lists staff profiles scoped strictly to the caller's branch (or all/filtered branches for corporate roles).
 */
staffRouter.get(
  '/',
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  requireRole('super_admin', 'corporate_viewer', 'branch_manager'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const whereClause = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};

      const staffList = await prisma.staffProfile.findMany({
        where: whereClause,
        include: {
          branch: { select: { id: true, name: true, slug: true, state: true } },
          department: { select: { id: true, name: true, departmentKey: true } },
        },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      });

      res.json(successResponse(staffList));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/staff/invite
 * Invite-Only Staff Onboarding:
 * - Uses Supabase Service Role `auth.admin.inviteUserByEmail`
 * - Enforces role hierarchy (`super_admin` vs `branch_manager`)
 * - Enforces branch isolation and configured `branch_departments`
 */
staffRouter.post(
  '/invite',
  inviteRateLimiter,
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  requireRole('super_admin', 'branch_manager'),
  enforceBranchScope('branchId'),
  validateRequest({ body: inviteStaffSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const inviter = req.staff!;
      const { email, fullName, phone, role, branchId, departmentId } = req.body as {
        email: string;
        fullName: string;
        phone?: string | null;
        role: StaffRole;
        branchId?: string | null;
        departmentId?: string | null;
      };

      // 1. Validate inviter -> target role hierarchy
      if (!canInviteRole(inviter.role, role)) {
        throw new ForbiddenError(
          `Role "${inviter.role}" is not permitted to invite staff with role "${role}".`,
          'INVITE_ROLE_FORBIDDEN'
        );
      }

      // 2. Resolve branchId & departmentId according to corporate vs branch rules
      let targetBranchId: string | null = null;
      let targetDepartmentId: string | null = null;

      if (isCorporateRole(role)) {
        if (branchId) {
          throw new BadRequestError(
            `Corporate role "${role}" must not be scoped to a specific branch (branchId must be null).`
          );
        }
        targetBranchId = null;
        targetDepartmentId = null;
      } else {
        targetBranchId = inviter.role === 'branch_manager' ? inviter.branchId : branchId ?? null;

        if (!targetBranchId) {
          throw new BadRequestError(
            `Branch role "${role}" requires a valid branchId.`,
            'BRANCH_REQUIRED'
          );
        }

        // Verify target branch exists and is active
        const branch = await prisma.branch.findUnique({
          where: { id: targetBranchId },
          include: { departments: true },
        });
        if (!branch) {
          throw new NotFoundError('Target branch not found.');
        }

        // Verify department belongs to this branch and is active
        const requiredDeptKey = ROLE_TO_DEPARTMENT_KEY[role];
        if (departmentId) {
          const dept = branch.departments.find((d) => d.id === departmentId && d.isActive);
          if (!dept) {
            throw new BadRequestError(
              'Selected department is not active or does not belong to the target branch.',
              'INVALID_DEPARTMENT'
            );
          }
          targetDepartmentId = dept.id;
        } else if (requiredDeptKey) {
          const matchingDept = branch.departments.find(
            (d) => d.departmentKey === requiredDeptKey && d.isActive
          );
          if (!matchingDept) {
            throw new BadRequestError(
              `Branch "${branch.name}" does not have an active "${requiredDeptKey}" department configured.`,
              'DEPARTMENT_NOT_CONFIGURED'
            );
          }
          targetDepartmentId = matchingDept.id;
        }
      }

      // 3. Provision self-hosted auth account + generate 72h invitation token (zero Supabase rate limit)
      const inviteToken = crypto.randomBytes(32).toString('hex');
      const inviteExpiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
      const inviteUrl = `${env.FRONTEND_URL}/accept-invite?token=${inviteToken}`;

      const existingStaffByEmail = await prisma.staffProfile.findUnique({
        where: { email },
      });

      const account = await prisma.userAccount.upsert({
        where: { email },
        update: {
          fullName,
          inviteToken,
          inviteExpiresAt,
        },
        create: {
          ...(existingStaffByEmail ? { id: existingStaffByEmail.id } : {}),
          email,
          fullName,
          inviteToken,
          inviteExpiresAt,
        },
      });

      const authUserId = account.id;

      // 4. Upsert PostgreSQL staff_profiles (Authorization Source of Truth)
      const staffProfile = await prisma.staffProfile.upsert({
        where: { id: authUserId },
        update: {
          branchId: targetBranchId,
          departmentId: targetDepartmentId,
          fullName,
          email,
          phone: phone ?? null,
          role,
          isActive: true,
          invitedBy: inviter.id,
        },
        create: {
          id: authUserId,
          branchId: targetBranchId,
          departmentId: targetDepartmentId,
          fullName,
          email,
          phone: phone ?? null,
          role,
          isActive: true,
          invitedBy: inviter.id,
        },
        include: {
          branch: { select: { id: true, name: true, slug: true, state: true } },
          department: { select: { id: true, name: true, departmentKey: true } },
        },
      });

      const cmsRow = await prisma.siteSetting
        .findUnique({ where: { key: 'travelview_website_cms' }, select: { value: true } })
        .catch(() => null);
      const cmsVal =
        cmsRow?.value && typeof cmsRow.value === 'object'
          ? (cmsRow.value as { logoUrl?: string | null; websiteName?: string | null })
          : null;

      const invitationSent = await notificationService.sendStaffInviteEmail({
        email,
        fullName,
        roleLabel: ROLE_LABELS[role],
        branchName: staffProfile.branch?.name ?? null,
        inviteUrl,
        logoUrl: cmsVal?.logoUrl ?? null,
        websiteName: cmsVal?.websiteName ?? null,
      });

      res.status(201).json(
        successResponse({
          staffProfile,
          invitationSent,
          inviteUrl,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/staff/:id/status
 * Immediately activates or deactivates a staff member (`is_active = false` blocks the very next request).
 */
staffRouter.patch(
  '/:id/status',
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  requireRole('super_admin', 'branch_manager'),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: updateStaffStatusSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const caller = req.staff!;
      const { id } = req.params;
      const { isActive } = req.body as { isActive: boolean };

      if (id === caller.id) {
        throw new BadRequestError('You cannot deactivate your own active session account.');
      }

      const target = await prisma.staffProfile.findUnique({
        where: { id },
      });

      if (!target) {
        throw new NotFoundError('Staff profile not found.');
      }

      // Branch managers may only toggle non-corporate operational staff inside their own branch
      if (caller.role === 'branch_manager') {
        if (target.branchId !== caller.branchId) {
          throw new ForbiddenError(
            'You can only manage staff assigned to your own branch.',
            'BRANCH_SCOPE_VIOLATION'
          );
        }
        if (
          target.role === 'super_admin' ||
          target.role === 'corporate_viewer' ||
          target.role === 'branch_manager'
        ) {
          throw new ForbiddenError(
            'Branch managers cannot alter the status of corporate staff or peer branch managers.'
          );
        }
      }

      const updated = await prisma.staffProfile.update({
        where: { id },
        data: { isActive },
        include: {
          branch: { select: { id: true, name: true, slug: true, state: true } },
          department: { select: { id: true, name: true, departmentKey: true } },
        },
      });

      res.json(successResponse(updated));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/staff/:id/role
 * Allows Super Admin to reassign a staff member's role and branch (syncs Supabase app_metadata too).
 */
staffRouter.patch(
  '/:id/role',
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  requireRole('super_admin'),
  validateRequest({ params: idParamSchema, body: updateStaffRoleSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const caller = req.staff!;
      const { id } = req.params;
      const { role, branchId } = req.body as {
        role: StaffRole;
        branchId?: string | null;
      };

      if (id === caller.id) {
        throw new BadRequestError('You cannot change your own active Super Admin role.');
      }

      const target = await prisma.staffProfile.findUnique({
        where: { id },
      });

      if (!target) {
        throw new NotFoundError('Staff profile not found.');
      }

      let targetBranchId: string | null = null;
      let targetDepartmentId: string | null = null;

      if (isCorporateRole(role)) {
        targetBranchId = null;
        targetDepartmentId = null;
      } else {
        targetBranchId = branchId ?? target.branchId;
        if (!targetBranchId) {
          throw new BadRequestError(
            `Operational role "${role}" requires a branch assignment.`
          );
        }

        const expectedDeptKey = ROLE_TO_DEPARTMENT_KEY[role];
        if (expectedDeptKey) {
          const dept = await prisma.branchDepartment.findUnique({
            where: {
              branchId_departmentKey: {
                branchId: targetBranchId,
                departmentKey: expectedDeptKey,
              },
            },
          });
          targetDepartmentId = dept?.id ?? null;
        }
      }

      const updated = await prisma.staffProfile.update({
        where: { id },
        data: {
          role,
          branchId: targetBranchId,
          departmentId: targetDepartmentId,
        },
        include: {
          branch: { select: { id: true, name: true, slug: true, state: true } },
          department: { select: { id: true, name: true, departmentKey: true } },
        },
      });

      res.json(successResponse(updated));
    } catch (err) {
      next(err);
    }
  }
);
