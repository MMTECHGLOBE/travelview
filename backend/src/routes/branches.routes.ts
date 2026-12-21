import { Router, Request, Response, NextFunction } from 'express';
import {
  createBranchSchema,
  DepartmentKey,
  updateBranchSchema,
  uuidSchema,
} from '@travelview/shared';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import {
  authenticateJwt,
  attachStaffProfile,
  optionalAuthenticateJwt,
  requireRole,
  requireStaff,
} from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { successResponse } from '../utils/api-response';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';

export const branchesRouter = Router();

const DEFAULT_BRANCH_DEPARTMENTS: Array<{ name: string; departmentKey: DepartmentKey }> = [
  { name: 'Branch Manager (Admin)', departmentKey: 'admin' },
  { name: 'Front Desk', departmentKey: 'front_desk' },
  { name: 'Housekeeping (Laundry)', departmentKey: 'housekeeping' },
  { name: 'Kitchen', departmentKey: 'kitchen' },
  { name: 'Accounts & Finance', departmentKey: 'accounts' },
];

const idParamSchema = z.object({ id: uuidSchema });

/**
 * GET /api/branches
 * Public listing of active hotel branches (corporate roles see all branches including inactive).
 */
branchesRouter.get(
  '/',
  optionalAuthenticateJwt,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      let includeInactive = false;
      if (req.authUser) {
        const staff = await prisma.staffProfile.findUnique({
          where: { id: req.authUser.id },
          select: { role: true, isActive: true },
        });
        if (staff?.isActive && (staff.role === 'super_admin' || staff.role === 'corporate_viewer')) {
          includeInactive = true;
        }
      }

      const branches = await prisma.branch.findMany({
        where: includeInactive ? {} : { isActive: true },
        include: {
          departments: {
            where: includeInactive ? {} : { isActive: true },
            orderBy: { name: 'asc' },
          },
          _count: {
            select: {
              roomCategories: true,
              rooms: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      res.json(successResponse(branches));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/branches/:slug
 * Public dynamic branch details with departments and active room categories.
 */
branchesRouter.get('/:slug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { slug } = req.params;

    const branch = await prisma.branch.findUnique({
      where: { slug: slug.toLowerCase() },
      include: {
        departments: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
        },
        roomCategories: {
          where: { isActive: true },
          include: {
            _count: {
              select: { rooms: true },
            },
          },
          orderBy: { basePricePerNight: 'asc' },
        },
      },
    });

    if (!branch) {
      throw new NotFoundError(`Branch "${slug}" not found.`);
    }

    res.json(successResponse(branch));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/branches
 * Super Admin ONLY: Dynamically creates a new branch and configures its departments without redeploying.
 */
branchesRouter.post(
  '/',
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  requireRole('super_admin'),
  validateRequest({ body: createBranchSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        name,
        slug,
        state,
        address,
        phone,
        email,
        description,
        heroImage,
        galleryImages,
        policies,
        isActive,
        departments,
      } = req.body;

      const existing = await prisma.branch.findUnique({ where: { slug } });
      if (existing) {
        throw new ConflictError(`A branch with slug "${slug}" already exists.`);
      }

      const departmentsToCreate =
        departments && departments.length > 0 ? departments : DEFAULT_BRANCH_DEPARTMENTS;

      const branch = await prisma.$transaction(async (tx) => {
        return tx.branch.create({
          data: {
            name,
            slug,
            state,
            address,
            phone,
            email,
            description: description ?? null,
            heroImage: heroImage ?? null,
            galleryImages: galleryImages ?? [],
            policies: policies ?? {},
            isActive: isActive ?? true,
            departments: {
              create: departmentsToCreate.map(
                (d: { name: string; departmentKey: DepartmentKey; isActive?: boolean }) => ({
                  name: d.name,
                  departmentKey: d.departmentKey,
                  isActive: d.isActive ?? true,
                })
              ),
            },
          },
          include: {
            departments: true,
          },
        });
      });

      res.status(201).json(successResponse(branch));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/branches/:id
 * Super Admin ONLY: Updates branch metadata, policies, or active departments.
 */
branchesRouter.patch(
  '/:id',
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  requireRole('super_admin', 'branch_manager'),
  validateRequest({ params: idParamSchema, body: updateBranchSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const caller = req.staff!;
      const { departments, ...branchFields } = req.body;

      if (caller.role === 'branch_manager' && caller.branchId !== id) {
        throw new ForbiddenError('You can only update your own assigned branch.');
      }

      const safeFields =
        caller.role === 'branch_manager'
          ? {
              ...(branchFields.heroImage !== undefined ? { heroImage: branchFields.heroImage } : {}),
              ...(branchFields.galleryImages !== undefined ? { galleryImages: branchFields.galleryImages } : {}),
              ...(branchFields.description !== undefined ? { description: branchFields.description } : {}),
              ...(branchFields.phone !== undefined ? { phone: branchFields.phone } : {}),
              ...(branchFields.address !== undefined ? { address: branchFields.address } : {}),
            }
          : branchFields;

      const existing = await prisma.branch.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundError('Branch not found.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        if (caller.role === 'super_admin' && Array.isArray(departments)) {
          for (const dept of departments) {
            await tx.branchDepartment.upsert({
              where: {
                branchId_departmentKey: {
                  branchId: id,
                  departmentKey: dept.departmentKey,
                },
              },
              update: {
                name: dept.name,
                isActive: dept.isActive ?? true,
              },
              create: {
                branchId: id,
                name: dept.name,
                departmentKey: dept.departmentKey,
                isActive: dept.isActive ?? true,
              },
            });
          }
        }

        return tx.branch.update({
          where: { id },
          data: safeFields,
          include: {
            departments: { orderBy: { name: 'asc' } },
          },
        });
      });

      res.json(successResponse(updated));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/branches/:id
 * Super Admin ONLY: Permanently deletes a branch and its related rooms/records
 * (blocked if guests are currently checked in).
 */
branchesRouter.delete(
  '/:id',
  authenticateJwt,
  attachStaffProfile,
  requireStaff,
  requireRole('super_admin'),
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const existing = await prisma.branch.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundError('Branch not found.');
      }

      const checkedInCount = await prisma.booking.count({
        where: {
          branchId: id,
          bookingStatus: 'CHECKED_IN',
        },
      });

      if (checkedInCount > 0) {
        throw new ConflictError(
          `You cannot delete ${existing.name} while ${checkedInCount} guest${checkedInCount === 1 ? ' is' : 's are'} still checked in. Please check them out first.`
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.housekeepingLog.deleteMany({ where: { branchId: id } });
        await tx.payment.deleteMany({ where: { branchId: id } });
        await tx.booking.deleteMany({ where: { branchId: id } });
        await tx.room.deleteMany({ where: { branchId: id } });
        await tx.roomCategory.deleteMany({ where: { branchId: id } });
        await tx.staffProfile.updateMany({
          where: { branchId: id },
          data: { branchId: null, departmentId: null },
        });
        await tx.branchDepartment.deleteMany({ where: { branchId: id } });
        await tx.branch.delete({ where: { id } });
      });

      res.json(successResponse({ id, name: existing.name, deleted: true }));
    } catch (err) {
      next(err);
    }
  }
);
