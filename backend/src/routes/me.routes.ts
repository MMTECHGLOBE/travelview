import bcrypt from 'bcryptjs';
import { Router, Request, Response, NextFunction } from 'express';
import {
  changePasswordSchema,
  getDashboardRouteForRole,
  getPermissionsForRole,
  MeResponse,
  StaffRole,
  updateOwnProfileSchema,
} from '@travelview/shared';
import { prisma } from '../config/prisma';
import { authenticateJwt, attachStaffProfile, requireStaff } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import {
  resolveAvatarStorageUrl,
  saveStaffProfileMeta,
} from '../services/staff-profile-meta';
import { successResponse } from '../utils/api-response';
import { BadRequestError, UnauthorizedError } from '../utils/errors';

export const meRouter = Router();

/**
 * GET /api/me
 * Verifies Bearer JWT, checks PostgreSQL `staff_profiles` (rejects with 403 if is_active === false),
 * and returns `{ user, staffProfile, permissions, defaultDashboard }`.
 */
meRouter.get(
  '/',
  authenticateJwt,
  attachStaffProfile,
  (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.authUser) {
        throw new UnauthorizedError('Authenticated user session is required.');
      }

      const staffProfile = req.staff ?? null;
      const permissions = staffProfile ? getPermissionsForRole(staffProfile.role) : [];
      const defaultDashboard = getDashboardRouteForRole(staffProfile?.role ?? null);

      const payload: MeResponse = {
        user: req.authUser,
        staffProfile,
        permissions,
        defaultDashboard,
      };

      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json(successResponse(payload));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/me/profile
 * Allows any active authenticated staff member to update their own name, phone, job title, bio, and profile photo.
 */
meRouter.patch(
  '/profile',
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  validateRequest({ body: updateOwnProfileSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const authUser = req.authUser!;
      const body = req.body as {
        fullName?: string;
        phone?: string | null;
        jobTitle?: string | null;
        bio?: string | null;
        avatarUrl?: string | null;
      };

      const trimmedName = body.fullName?.trim();
      const trimmedPhone =
        body.phone !== undefined ? (body.phone?.trim() || null) : undefined;

      const updatedStaff = await prisma.staffProfile.update({
        where: { id: staff.id },
        data: {
          ...(trimmedName ? { fullName: trimmedName } : {}),
          ...(trimmedPhone !== undefined ? { phone: trimmedPhone } : {}),
        },
        include: {
          branch: { select: { id: true, name: true, slug: true, state: true } },
          department: { select: { id: true, name: true, departmentKey: true } },
        },
      });

      if (trimmedName) {
        await prisma.userAccount
          .updateMany({
            where: { OR: [{ id: authUser.id }, { email: staff.email }] },
            data: { fullName: trimmedName },
          })
          .catch(() => {});
      }

      let resolvedAvatar: string | null | undefined = undefined;
      if (body.avatarUrl !== undefined) {
        try {
          resolvedAvatar = await resolveAvatarStorageUrl(staff.id, body.avatarUrl);
        } catch (uploadErr) {
          throw new BadRequestError(
            uploadErr instanceof Error ? uploadErr.message : 'Invalid profile photo.'
          );
        }
      }

      const meta = await saveStaffProfileMeta(
        staff.id,
        {
          ...(resolvedAvatar !== undefined ? { avatarUrl: resolvedAvatar } : {}),
          ...(body.jobTitle !== undefined ? { jobTitle: body.jobTitle?.trim() || null } : {}),
          ...(body.bio !== undefined ? { bio: body.bio?.trim() || null } : {}),
        },
        staff.id
      );

      const hydratedProfile = {
        id: updatedStaff.id,
        branchId: updatedStaff.branchId,
        departmentId: updatedStaff.departmentId,
        fullName: updatedStaff.fullName,
        email: updatedStaff.email,
        phone: updatedStaff.phone,
        avatarUrl: meta.avatarUrl,
        jobTitle: meta.jobTitle,
        bio: meta.bio,
        role: updatedStaff.role as StaffRole,
        isActive: updatedStaff.isActive,
        invitedBy: updatedStaff.invitedBy,
        createdAt: updatedStaff.createdAt.toISOString(),
        branch: updatedStaff.branch,
        department: updatedStaff.department,
      };

      const payload: MeResponse = {
        user: {
          ...authUser,
          fullName: updatedStaff.fullName,
        },
        staffProfile: hydratedProfile,
        permissions: getPermissionsForRole(hydratedProfile.role),
        defaultDashboard: getDashboardRouteForRole(hydratedProfile.role),
      };

      res.json(successResponse(payload));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/me/change-password
 * Allows any authenticated staff member to update their password after verifying their current password.
 */
meRouter.post(
  '/change-password',
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  validateRequest({ body: changePasswordSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = req.authUser!;
      const { currentPassword, newPassword } = req.body as {
        currentPassword: string;
        newPassword: string;
      };

      const account =
        (await prisma.userAccount.findUnique({ where: { id: authUser.id } })) ||
        (await prisma.userAccount.findUnique({ where: { email: authUser.email.toLowerCase() } }));

      if (!account || !account.passwordHash) {
        throw new BadRequestError('Account password record not found.');
      }

      const valid = await bcrypt.compare(currentPassword, account.passwordHash);
      if (!valid) {
        throw new BadRequestError('Current password is incorrect.');
      }

      const nextHash = await bcrypt.hash(newPassword, 12);
      await prisma.userAccount.update({
        where: { id: account.id },
        data: { passwordHash: nextHash },
      });

      res.json(successResponse({ updated: true }));
    } catch (err) {
      next(err);
    }
  }
);
