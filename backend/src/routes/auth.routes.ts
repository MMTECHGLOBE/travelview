import { Router, Request, Response, NextFunction } from 'express';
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
import { getStaffProfileMeta } from '../services/staff-profile-meta';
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
          ...staffProfile,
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
