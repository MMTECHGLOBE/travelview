import { Request, Response, NextFunction } from 'express';
import {
  AuthenticatedUserSummary,
  hasPermission,
  isCorporateRole,
  Permission,
  StaffProfile,
  StaffRole,
} from '@travelview/shared';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { getStaffProfileMeta } from '../services/staff-profile-meta';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

interface JwtPayload {
  sub: string;
  email: string;
  fullName?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUserSummary;
      staff?: StaffProfile | null;
      scopedBranchId?: string | null;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * 1. Strictly verifies signed self-hosted Bearer JWT on every protected request.
 *    No hardcoded fallback secret, token prefix shortcuts, or forged tokens are accepted.
 */
export async function authenticateJwt(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    return next(
      new UnauthorizedError('Missing or malformed Authorization header. Expected "Bearer <jwt>".')
    );
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    if (!decoded?.sub || !decoded?.email) {
      return next(new UnauthorizedError('Invalid or expired authentication token.'));
    }

    req.authUser = {
      id: decoded.sub,
      email: decoded.email.toLowerCase(),
      fullName: decoded.fullName ?? null,
    };

    next();
  } catch (err) {
    next(
      new UnauthorizedError(
        err instanceof Error ? `JWT verification failed: ${err.message}` : 'JWT verification failed'
      )
    );
  }
}

/**
 * Optional JWT verification for customer routes that support both authenticated and guest access.
 */
export async function optionalAuthenticateJwt(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    if (decoded?.sub && decoded?.email) {
      req.authUser = {
        id: decoded.sub,
        email: decoded.email.toLowerCase(),
        fullName: decoded.fullName ?? null,
      };
    }
  } catch {
    // Non-blocking for public endpoints
  }
  next();
}

/**
 * 2. Loads the PostgreSQL `staff_profiles` authorization record for the authenticated user.
 *    - If no row exists, sets `req.staff = null` (standard customer).
 *    - If a row exists and `isActive === false`, IMMEDIATELY rejects with 403 Forbidden.
 */
export async function attachStaffProfile(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.authUser) {
    return next(new UnauthorizedError('Authentication required before loading staff profile.'));
  }

  try {
    const record = await prisma.staffProfile.findUnique({
      where: { id: req.authUser.id },
      include: {
        branch: {
          select: { id: true, name: true, slug: true, state: true },
        },
        department: {
          select: { id: true, name: true, departmentKey: true },
        },
      },
    });

    if (!record) {
      req.staff = null;
      return next();
    }

    if (!record.isActive) {
      return next(
        new ForbiddenError(
          'Your staff account has been deactivated. Contact your Branch Manager or Corporate HQ.',
          'STAFF_DEACTIVATED'
        )
      );
    }

    const meta = await getStaffProfileMeta(record.id);

    req.staff = {
      id: record.id,
      branchId: record.branchId,
      departmentId: record.departmentId,
      fullName: record.fullName,
      email: record.email,
      phone: record.phone,
      avatarUrl: meta.avatarUrl,
      jobTitle: meta.jobTitle,
      bio: meta.bio,
      role: record.role as StaffRole,
      isActive: record.isActive,
      invitedBy: record.invitedBy,
      createdAt: record.createdAt.toISOString(),
      branch: record.branch
        ? {
            id: record.branch.id,
            name: record.branch.name,
            slug: record.branch.slug,
            state: record.branch.state,
          }
        : null,
      department: record.department
        ? {
            id: record.department.id,
            name: record.department.name,
            departmentKey: record.department.departmentKey,
          }
        : null,
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * 3. Ensures the authenticated caller has an active staff profile (blocks customers).
 */
export function requireStaff(req: Request, _res: Response, next: NextFunction): void {
  if (!req.authUser) {
    return next(new UnauthorizedError());
  }
  if (!req.staff) {
    return next(new ForbiddenError('Staff authorization is required for this endpoint.', 'STAFF_ONLY'));
  }
  if (!req.staff.isActive) {
    return next(new ForbiddenError('Staff account is inactive.', 'STAFF_DEACTIVATED'));
  }
  next();
}

/**
 * 4. Restricts access to specific StaffRole values.
 */
export function requireRole(...allowedRoles: StaffRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.staff) {
      return next(new ForbiddenError('Staff authorization required.'));
    }

    if (!allowedRoles.includes(req.staff.role)) {
      return next(
        new ForbiddenError(
          `Role "${req.staff.role}" does not have permission to access this resource.`,
          'INSUFFICIENT_ROLE'
        )
      );
    }
    next();
  };
}

/**
 * 5. Restricts access using the shared RBAC permission matrix.
 */
export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.staff) {
      return next(new ForbiddenError('Staff authorization required.'));
    }

    if (!hasPermission(req.staff.role, permission)) {
      return next(
        new ForbiddenError(
          `Missing required permission "${permission}" for role "${req.staff.role}".`,
          'INSUFFICIENT_PERMISSION'
        )
      );
    }
    next();
  };
}

/**
 * 6. Strict Multi-Branch Isolation Guard:
 *    - Corporate roles (`super_admin`, `corporate_viewer`) may operate across all branches
 *      and optionally filter by a requested `branchId` (params, query, or body).
 *    - Branch-scoped roles are ALWAYS locked to `req.staff.branchId`; any attempt to supply
 *      another branch's ID is rejected with `403 BRANCH_SCOPE_VIOLATION`.
 */
export function enforceBranchScope(branchField = 'branchId') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.staff) {
      return next(new ForbiddenError('Staff authorization required.'));
    }

    const requestedBranchId =
      (typeof req.params?.[branchField] === 'string' && req.params[branchField]) ||
      (typeof req.query?.[branchField] === 'string' && req.query[branchField]) ||
      (typeof req.body?.[branchField] === 'string' && req.body[branchField]) ||
      null;

    if (isCorporateRole(req.staff.role)) {
      req.scopedBranchId = requestedBranchId;
      return next();
    }

    if (!req.staff.branchId) {
      return next(
        new ForbiddenError(
          'Branch-scoped staff account is missing an assigned branch.',
          'MISSING_BRANCH_ASSIGNMENT'
        )
      );
    }

    if (requestedBranchId && requestedBranchId !== req.staff.branchId) {
      return next(
        new ForbiddenError(
          'Cross-branch access is prohibited. You may only access data for your assigned branch.',
          'BRANCH_SCOPE_VIOLATION'
        )
      );
    }

    req.scopedBranchId = req.staff.branchId;
    next();
  };
}
