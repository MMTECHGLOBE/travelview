import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import {
  getDashboardRouteForRole,
  getPermissionsForRole,
  ROLE_LABELS,
} from '@travelview/shared';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { notificationService } from '../services/notifications';
import { getStaffProfileMeta } from '../services/staff-profile-meta';
import { logAudit } from '../services/ops-audit.service';
import { MANAGER_PIN_REGEX, setManagerPin, verifyManagerPin } from '../services/manager-pin.service';
import {
  attachStaffProfile,
  authenticateJwt,
  enforceBranchScope,
  requireRole,
  requireStaff,
} from '../middleware/auth.middleware';
import { createRateLimiter } from '../middleware/rate-limit.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { successResponse } from '../utils/api-response';
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors';

export const authRouter = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 40,
});

const loginSchema = z.object({
  email: z.string().email().transform((v) => v.trim().toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  fullName: z.string().min(2).max(120).transform((v) => v.trim()),
  email: z.string().email().transform((v) => v.trim().toLowerCase()),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const acceptInviteSchema = z.object({
  token: z.string().min(16, 'Invalid invitation token'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

function signUserJwt(account: { id: string; email: string; fullName: string }): string {
  return jwt.sign(
    {
      sub: account.id,
      email: account.email,
      fullName: account.fullName,
    },
    env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

async function buildMePayload(account: { id: string; email: string; fullName: string }) {
  let staffProfile = await prisma.staffProfile.findUnique({
    where: { id: account.id },
    include: {
      branch: { select: { id: true, name: true, slug: true, state: true } },
      department: { select: { id: true, name: true, departmentKey: true } },
    },
  });

  if (!staffProfile) {
    staffProfile = await prisma.staffProfile.findUnique({
      where: { email: account.email.toLowerCase() },
      include: {
        branch: { select: { id: true, name: true, slug: true, state: true } },
        department: { select: { id: true, name: true, departmentKey: true } },
      },
    });
  }

  if (staffProfile && !staffProfile.isActive) {
    throw new ForbiddenError(
      'Your staff account has been deactivated by an administrator. Contact HQ for access.',
      'STAFF_DEACTIVATED'
    );
  }

  const permissions = staffProfile ? getPermissionsForRole(staffProfile.role) : [];
  const defaultDashboard = getDashboardRouteForRole(staffProfile?.role ?? null);
  const meta = staffProfile ? await getStaffProfileMeta(staffProfile.id) : null;

  return {
    user: {
      id: account.id,
      email: account.email,
      fullName: account.fullName,
    },
    staffProfile: staffProfile
      ? {
          id: staffProfile.id,
          branchId: staffProfile.branchId,
          departmentId: staffProfile.departmentId,
          fullName: staffProfile.fullName,
          email: staffProfile.email,
          phone: staffProfile.phone,
          role: staffProfile.role,
          isActive: staffProfile.isActive,
          invitedBy: staffProfile.invitedBy,
          createdAt: staffProfile.createdAt,
          branch: staffProfile.branch,
          department: staffProfile.department,
          avatarUrl: meta?.avatarUrl ?? null,
          jobTitle: meta?.jobTitle ?? null,
          bio: meta?.bio ?? null,
        }
      : null,
    permissions,
    defaultDashboard,
  };
}

/**
 * POST /api/auth/login
 * Self-hosted email + password authentication returning a signed JWT.
 */
authRouter.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body as z.infer<typeof loginSchema>;

      const account = await prisma.userAccount.findUnique({
        where: { email },
      });

      if (!account || !account.passwordHash) {
        throw new UnauthorizedError(
          account && !account.passwordHash
            ? 'Please activate your account using your invitation link first.'
            : 'Invalid email or password.'
        );
      }

      const valid = await bcrypt.compare(password, account.passwordHash);
      if (!valid) {
        throw new UnauthorizedError('Invalid email or password.');
      }

      const me = await buildMePayload(account);
      const token = signUserJwt(account);

      res.json(successResponse({ token, me }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/auth/register
 * Guest self-registration (never assigns staff roles).
 */
authRouter.post(
  '/register',
  authRateLimiter,
  validateRequest({ body: registerSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { fullName, email, password } = req.body as z.infer<typeof registerSchema>;

      const existing = await prisma.userAccount.findUnique({
        where: { email },
      });
      if (existing) {
        throw new BadRequestError('An account with this email already exists. Please sign in.');
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const account = await prisma.userAccount.create({
        data: {
          email,
          fullName,
          passwordHash,
        },
      });

      const me = await buildMePayload(account);
      const token = signUserJwt(account);

      res.status(201).json(successResponse({ token, me }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/auth/invite/:token
 * Validates a staff invitation token and returns welcome metadata.
 */
authRouter.get(
  '/invite/:token',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = String(req.params.token || '').trim();
      if (!token) {
        throw new BadRequestError('Invitation token is required.');
      }

      const account = await prisma.userAccount.findUnique({
        where: { inviteToken: token },
      });

      if (!account || !account.inviteExpiresAt || account.inviteExpiresAt < new Date()) {
        throw new NotFoundError('This invitation link is invalid or has expired.');
      }

      const staffProfile = await prisma.staffProfile.findUnique({
        where: { email: account.email },
        include: {
          branch: { select: { id: true, name: true, slug: true, state: true } },
        },
      });

      res.json(
        successResponse({
          email: account.email,
          fullName: staffProfile?.fullName || account.fullName,
          role: staffProfile?.role ?? null,
          roleLabel: staffProfile ? ROLE_LABELS[staffProfile.role] : null,
          branchName: staffProfile?.branch?.name ?? null,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/auth/accept-invite
 * Sets the invited staff member's password, activates account, and signs them in.
 */
authRouter.post(
  '/accept-invite',
  authRateLimiter,
  validateRequest({ body: acceptInviteSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token, password } = req.body as z.infer<typeof acceptInviteSchema>;

      const account = await prisma.userAccount.findUnique({
        where: { inviteToken: token },
      });

      if (!account || !account.inviteExpiresAt || account.inviteExpiresAt < new Date()) {
        throw new BadRequestError('This invitation link is invalid or has expired.');
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const updated = await prisma.userAccount.update({
        where: { id: account.id },
        data: {
          passwordHash,
          inviteToken: null,
          inviteExpiresAt: null,
        },
      });

      const me = await buildMePayload(updated);
      const jwtToken = signUserJwt(updated);

      res.json(successResponse({ token: jwtToken, me }));
    } catch (err) {
      next(err);
    }
  }
);

const forgotPasswordSchema = z.object({
  email: z.string().email().transform((v) => v.trim().toLowerCase()),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Invalid reset token'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

/**
 * POST /api/auth/forgot-password
 * Sends a 1-hour password reset email via Resend without leaking account existence.
 */
authRouter.post(
  '/forgot-password',
  authRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email } = req.body as z.infer<typeof forgotPasswordSchema>;

      const account = await prisma.userAccount.findUnique({ where: { email } });
      if (account) {
        const resetToken = crypto.randomBytes(32).toString('hex');
        const inviteExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
        await prisma.userAccount.update({
          where: { id: account.id },
          data: { inviteToken: resetToken, inviteExpiresAt },
        });

        const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${resetToken}`;
        await notificationService.sendPasswordResetEmail({
          email: account.email,
          fullName: account.fullName,
          resetUrl,
        });
      }

      res.json(
        successResponse({
          message:
            'If an account exists for that email address, a password reset link has been sent.',
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/auth/reset-password
 * Verifies reset token, sets new password, and signs the user in.
 */
authRouter.post(
  '/reset-password',
  authRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token, password } = req.body as z.infer<typeof resetPasswordSchema>;

      const account = await prisma.userAccount.findUnique({
        where: { inviteToken: token },
      });

      if (!account || !account.inviteExpiresAt || account.inviteExpiresAt < new Date()) {
        throw new BadRequestError('This password reset link is invalid or has expired.');
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const updated = await prisma.userAccount.update({
        where: { id: account.id },
        data: {
          passwordHash,
          inviteToken: null,
          inviteExpiresAt: null,
        },
      });

      const me = await buildMePayload(updated);
      const jwtToken = signUserJwt(updated);

      res.json(successResponse({ token: jwtToken, me }));
    } catch (err) {
      next(err);
    }
  }
);

const setPinSchema = z.object({
  pin: z.string().regex(MANAGER_PIN_REGEX, 'PIN must be 4 to 6 numeric digits.'),
  staffId: z.string().uuid().optional(),
});

const verifyPinSchema = z.object({
  pin: z.string().regex(MANAGER_PIN_REGEX, 'PIN must be 4 to 6 numeric digits.'),
  action: z.string().min(2).max(80),
  entityType: z.string().min(2).max(60).optional(),
  entityId: z.string().min(1).max(100).optional(),
  branchId: z.string().uuid().optional().nullable(),
});

/**
 * POST /api/auth/pin/set
 * Authenticated Branch Manager or Super Admin sets/updates their own 4–6 digit PIN.
 * Super Admin may also pass `staffId` to reset another manager's PIN.
 * Never returns `managerPinHash`. Writes an immutable `AuditLog` entry.
 */
authRouter.post(
  '/pin/set',
  authRateLimiter,
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  requireRole('branch_manager', 'super_admin'),
  validateRequest({ body: setPinSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = req.staff!;
      const { pin, staffId } = req.body as z.infer<typeof setPinSchema>;

      let targetStaffId = actor.id;
      let isReset = false;

      if (staffId && staffId !== actor.id) {
        if (actor.role !== 'super_admin') {
          throw new ForbiddenError(
            'Only Super Admin can reset another manager\'s PIN.',
            'INSUFFICIENT_ROLE'
          );
        }
        targetStaffId = staffId;
        isReset = true;
      }

      const target = await prisma.staffProfile.findUnique({
        where: { id: targetStaffId },
        select: { id: true, branchId: true, fullName: true, role: true, isActive: true },
      });

      if (!target || !target.isActive) {
        throw new NotFoundError('Target active staff account not found.');
      }

      if (target.role !== 'branch_manager' && target.role !== 'super_admin') {
        throw new BadRequestError(
          'Manager PINs can only be set for branch_manager or super_admin accounts.'
        );
      }

      await prisma.$transaction(async (tx) => {
        await setManagerPin({ staffId: target.id, pin, db: tx });
        await logAudit(tx, {
          userId: actor.id,
          userName: actor.fullName,
          userRole: actor.role,
          branchId: target.branchId ?? actor.branchId ?? null,
          module: 'SECURITY',
          action: isReset ? 'PIN_RESET' : 'PIN_SET',
          entityType: 'Staff',
          entityId: target.id,
          summary: isReset
            ? `${actor.fullName} reset Manager PIN for ${target.fullName}`
            : `${actor.fullName} set/updated their Manager PIN`,
          metadata: {
            targetStaffId: target.id,
            targetStaffName: target.fullName,
            resetByAdmin: isReset,
          },
        });
      });

      res.json(
        successResponse({
          updated: true,
          staffId: target.id,
          action: isReset ? 'PIN_RESET' : 'PIN_SET',
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/auth/pin/verify
 * Verifies a 4–6 digit Manager PIN against managers/admins authorized for `branchId`.
 * Logs `PIN_VERIFIED` or `PIN_FAILED` to the immutable `AuditLog` (never logs raw PIN).
 */
authRouter.post(
  '/pin/verify',
  authRateLimiter,
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  enforceBranchScope('branchId'),
  validateRequest({ body: verifyPinSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = req.staff!;
      const { pin, action, entityType, entityId } = req.body as z.infer<typeof verifyPinSchema>;
      const targetBranchId = req.scopedBranchId ?? actor.branchId ?? null;

      try {
        const verified = await verifyManagerPin({
          pin,
          branchId: targetBranchId,
        });

        await logAudit(prisma, {
          userId: actor.id,
          userName: actor.fullName,
          userRole: actor.role,
          branchId: targetBranchId,
          module: 'SECURITY',
          action: 'PIN_VERIFIED',
          entityType: entityType ?? 'SecurityCheck',
          entityId: entityId ?? actor.id,
          summary: `Manager PIN verified by ${verified.managerName} for ${action}`,
          metadata: {
            requestedAction: action,
            managerId: verified.managerId,
            managerName: verified.managerName,
            managerRole: verified.managerRole,
          },
        });

        res.json(
          successResponse({
            verified: true,
            managerId: verified.managerId,
            managerName: verified.managerName,
          })
        );
      } catch (verifyErr) {
        await logAudit(prisma, {
          userId: actor.id,
          userName: actor.fullName,
          userRole: actor.role,
          branchId: targetBranchId,
          module: 'SECURITY',
          action: 'PIN_FAILED',
          entityType: entityType ?? 'SecurityCheck',
          entityId: entityId ?? actor.id,
          summary: `Failed Manager PIN attempt by ${actor.fullName} for ${action}`,
          metadata: {
            requestedAction: action,
            reason: 'Invalid Manager PIN',
          },
        }).catch(() => {});

        throw verifyErr;
      }
    } catch (err) {
      next(err);
    }
  }
);
