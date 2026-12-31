import { Router, Request, Response, NextFunction } from 'express';
import {
  createRoomCategorySchema,
  createRoomSchema,
  frontDeskCheckInSchema,
  isStockPlaceholderImage,
  normalizeSiteSettings,
  parseCategoryHref,
  toggleRoomMaintenanceSchema,
  updateRoomCategorySchema,
  uuidSchema,
  walkInBookingSchema,
} from '@travelview/shared';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import {
  authenticateJwt,
  attachStaffProfile,
  enforceBranchScope,
  requireRole,
  requireStaff,
} from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { enumerateStayNights, generateBookingRef } from '../services/availability.service';
import { createOpsNotification, recordAuditLog } from '../services/ops-audit.service';
import { generateMaintenanceNumber } from './maintenance.routes';
import { successResponse } from '../utils/api-response';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';

export const opsRouter = Router();

const idParamSchema = z.object({ id: uuidSchema });

// All operational endpoints require an active staff session
opsRouter.use(authenticateJwt, attachStaffProfile, requireStaff);

// =============================================================================
// 1. CORPORATE HQ ANALYTICS (super_admin & corporate_viewer)
// =============================================================================

opsRouter.get(
  '/corporate/overview',
  requireRole('super_admin', 'corporate_viewer'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const startDate = typeof req.query.startDate === 'string' ? new Date(req.query.startDate) : null;
      const endDate = typeof req.query.endDate === 'string' ? new Date(req.query.endDate) : null;

      const paymentDateFilter =
        startDate || endDate
          ? {
              verifiedAt: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: new Date(endDate.getTime() + 86_400_000) } : {}),
              },
            }
          : {};

      const branches = await prisma.branch.findMany({
        include: {
          departments: { where: { isActive: true } },
          rooms: { select: { id: true, status: true } },
          payments: {
            where: { status: 'SUCCESS', ...paymentDateFilter },
            select: { amount: true, method: true },
          },
          bookings: {
            where: { bookingStatus: { in: ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT'] } },
            select: { id: true, bookingStatus: true, totalAmount: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      const branchStats = branches.map((b) => {
        const totalRooms = b.rooms.length;
        const occupiedRooms = b.rooms.filter((r) => r.status === 'OCCUPIED').length;
        const dirtyRooms = b.rooms.filter((r) => r.status === 'DIRTY').length;
        const maintenanceRooms = b.rooms.filter((r) => r.status === 'MAINTENANCE').length;
        const availableRooms = b.rooms.filter((r) => r.status === 'AVAILABLE').length;
        const operationalRooms = totalRooms - maintenanceRooms;
        const occupancyRate =
          operationalRooms > 0 ? Math.round((occupiedRooms / operationalRooms) * 1000) / 10 : 0;
        const confirmedRevenue = b.payments.reduce((sum, p) => sum + Number(p.amount), 0);

        return {
          id: b.id,
          name: b.name,
          slug: b.slug,
          state: b.state,
          isActive: b.isActive,
          departmentsCount: b.departments.length,
          totalRooms,
          availableRooms,
          occupiedRooms,
          dirtyRooms,
          maintenanceRooms,
          occupancyRate,
          revenue: confirmedRevenue,
          activeBookings: b.bookings.filter(
            (bk) => bk.bookingStatus === 'CONFIRMED' || bk.bookingStatus === 'CHECKED_IN'
          ).length,
        };
      });

      const totalRevenue = branchStats.reduce((sum, b) => sum + b.revenue, 0);
      const totalRooms = branchStats.reduce((sum, b) => sum + b.totalRooms, 0);
      const totalOccupied = branchStats.reduce((sum, b) => sum + b.occupiedRooms, 0);
      const avgOccupancy =
        totalRooms > 0 ? Math.round((totalOccupied / totalRooms) * 1000) / 10 : 0;

      res.json(
        successResponse({
          summary: {
            totalBranches: branchStats.length,
            totalRevenue,
            totalRooms,
            totalOccupied,
            avgOccupancy,
          },
          branches: branchStats,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 2. BRANCH MANAGER: ROOM CATEGORIES & PHYSICAL ROOM INVENTORY
// =============================================================================

opsRouter.get(
  '/categories',
  requireRole('super_admin', 'corporate_viewer', 'branch_manager', 'front_desk'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const where = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const categories = await prisma.roomCategory.findMany({
        where,
        include: {
          rooms: { orderBy: { roomNumber: 'asc' } },
          branch: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { basePricePerNight: 'asc' },
      });

      res.json(
        successResponse(
          categories.map((c) => ({
            ...c,
            basePricePerNight: Number(c.basePricePerNight),
          }))
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

opsRouter.post(
  '/categories',
  requireRole('super_admin', 'branch_manager'),
  enforceBranchScope('branchId'),
  validateRequest({ body: createRoomCategorySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetBranchId = req.scopedBranchId;
      if (!targetBranchId) {
        throw new BadRequestError('branchId is required when creating a room category.');
      }

      const category = await prisma.roomCategory.create({
        data: {
          branchId: targetBranchId,
          name: req.body.name,
          slug: req.body.slug,
          description: req.body.description ?? null,
          basePricePerNight: req.body.basePricePerNight,
          maxGuests: req.body.maxGuests,
          amenities: req.body.amenities ?? [],
          images: req.body.images ?? [],
          isActive: req.body.isActive ?? true,
        },
      });

      res.status(201).json(
        successResponse({
          ...category,
          basePricePerNight: Number(category.basePricePerNight),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

const WEBSITE_CMS_KEY = 'travelview_website_cms';

async function syncCategoryToWebsiteCms(params: {
  branchSlug: string;
  categorySlug: string;
  mode: 'update' | 'remove';
  name?: string;
  basePricePerNight?: number;
  primaryImage?: string | null;
}): Promise<void> {
  try {
    const row = await prisma.siteSetting.findUnique({ where: { key: WEBSITE_CMS_KEY } });
    const cms = normalizeSiteSettings(row?.value);
    const branchKey = params.branchSlug.toLowerCase();
    const catKey = params.categorySlug.toLowerCase();
    let changed = false;

    const updatedShowcase =
      params.mode === 'remove'
        ? cms.editorialShowcase.filter((tile) => {
            const parsed = parseCategoryHref(tile.href);
            const matches =
              parsed && parsed.branchSlug === branchKey && parsed.categorySlug === catKey;
            if (matches) changed = true;
            return !matches;
          })
        : cms.editorialShowcase.map((tile) => {
            const parsed = parseCategoryHref(tile.href);
            if (!parsed || parsed.branchSlug !== branchKey || parsed.categorySlug !== catKey) {
              return tile;
            }
            changed = true;
            const formattedPrice =
              typeof params.basePricePerNight === 'number'
                ? `₦${Math.round(params.basePricePerNight).toLocaleString('en-NG')} / night`
                : tile.subtitle;
            return {
              ...tile,
              ...(params.name ? { title: params.name } : {}),
              subtitle: formattedPrice,
              ...(params.primaryImage ? { image: params.primaryImage } : {}),
            };
          });

    if (changed) {
      await prisma.siteSetting.upsert({
        where: { key: WEBSITE_CMS_KEY },
        update: {
          value: { ...cms, editorialShowcase: updatedShowcase } as unknown as object,
          updatedBy: null,
        },
        create: {
          key: WEBSITE_CMS_KEY,
          value: { ...cms, editorialShowcase: updatedShowcase } as unknown as object,
          updatedBy: null,
        },
      });
    }
  } catch (syncErr) {
    console.warn('[Ops:Category] Failed to sync category to homepage CMS:', syncErr);
  }
}

opsRouter.patch(
  '/categories/:id',
  requireRole('super_admin', 'branch_manager'),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: updateRoomCategorySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.roomCategory.findUnique({
        where: { id: req.params.id },
        include: { branch: { select: { slug: true } } },
      });
      if (!existing) throw new NotFoundError('Room category not found.');
      if (req.scopedBranchId && existing.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Room category not found in your branch.');
      }

      if (req.body.isActive === false && req.staff?.role !== 'super_admin') {
        throw new ForbiddenError('Only Super Admin can deactivate or remove a room category.');
      }

      let nextImages: string[] | undefined = req.body.images;
      if (Array.isArray(nextImages)) {
        const trimmed = nextImages.map((u: string) => u.trim()).filter(Boolean);
        const realOnly = trimmed.filter((u: string) => !isStockPlaceholderImage(u));
        // Once real uploaded photos are provided, strip any seeded stock/Unsplash placeholders
        nextImages = realOnly.length > 0 ? realOnly : trimmed;
      }

      const updated = await prisma.roomCategory.update({
        where: { id: existing.id },
        data: {
          ...(req.body.name !== undefined ? { name: req.body.name } : {}),
          ...(req.body.description !== undefined ? { description: req.body.description } : {}),
          ...(req.body.basePricePerNight !== undefined
            ? { basePricePerNight: req.body.basePricePerNight }
            : {}),
          ...(req.body.maxGuests !== undefined ? { maxGuests: req.body.maxGuests } : {}),
          ...(req.body.amenities !== undefined ? { amenities: req.body.amenities } : {}),
          ...(nextImages !== undefined ? { images: nextImages } : {}),
          ...(req.body.isActive !== undefined ? { isActive: req.body.isActive } : {}),
        },
      });

      // Bidirectional sync: keep Homepage Showroom Featured Grid in sync with category
      // name, price, primary photo, and visibility (removed when deactivated).
      const primaryUploaded = updated.images.find((u) => !isStockPlaceholderImage(u)) ?? null;
      if (!updated.isActive) {
        await syncCategoryToWebsiteCms({
          branchSlug: existing.branch.slug,
          categorySlug: existing.slug,
          mode: 'remove',
        });
      } else {
        await syncCategoryToWebsiteCms({
          branchSlug: existing.branch.slug,
          categorySlug: existing.slug,
          mode: 'update',
          name: updated.name,
          basePricePerNight: Number(updated.basePricePerNight),
          primaryImage: primaryUploaded,
        });
      }

      res.json(
        successResponse({
          ...updated,
          basePricePerNight: Number(updated.basePricePerNight),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Super Admin ONLY: Permanently deletes a room category if it has no bookings or occupied rooms.
 * Branch managers can add rooms/categories, but cannot delete them.
 */
opsRouter.delete(
  '/categories/:id',
  requireRole('super_admin'),
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const category = await prisma.roomCategory.findUnique({
        where: { id: req.params.id },
        include: {
          branch: { select: { slug: true } },
          rooms: { select: { id: true, status: true } },
          _count: { select: { bookings: true } },
        },
      });
      if (!category) throw new NotFoundError('Room category not found.');

      const hasOccupiedRoom = category.rooms.some((r) => r.status === 'OCCUPIED');
      if (hasOccupiedRoom) {
        throw new ConflictError(
          'Cannot delete a room category while one of its rooms is currently occupied.'
        );
      }

      const activeBookings = await prisma.booking.count({
        where: {
          categoryId: category.id,
          bookingStatus: { in: ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'] },
        },
      });
      if (activeBookings > 0) {
        throw new ConflictError(
          `Cannot delete "${category.name}" because it has ${activeBookings} active booking(s).`
        );
      }

      if (category._count.bookings > 0) {
        throw new ConflictError(
          `Cannot permanently delete "${category.name}" because ${category._count.bookings} past booking(s) reference it. Hide it from the website instead so booking history stays intact.`,
          'CATEGORY_HAS_HISTORY'
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.room.deleteMany({ where: { categoryId: category.id } });
        await tx.roomCategory.delete({ where: { id: category.id } });
        await recordAuditLog(tx, {
          branchId: category.branchId,
          module: 'ROOMS',
          action: 'CATEGORY_DELETED',
          entityType: 'RoomCategory',
          entityId: category.id,
          summary: `Deleted room category "${category.name}" (${category.rooms.length} room(s) removed)`,
          beforeData: { name: category.name, slug: category.slug, roomCount: category.rooms.length },
          staff,
        });
      });

      await syncCategoryToWebsiteCms({
        branchSlug: category.branch.slug,
        categorySlug: category.slug,
        mode: 'remove',
      });

      res.json(successResponse({ deleted: true, id: category.id, name: category.name }));
    } catch (err) {
      next(err);
    }
  }
);

opsRouter.post(
  '/rooms',
  requireRole('super_admin', 'branch_manager'),
  enforceBranchScope('branchId'),
  validateRequest({ body: createRoomSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetBranchId = req.scopedBranchId;
      if (!targetBranchId) {
        throw new BadRequestError('branchId is required when creating a physical room.');
      }

      const category = await prisma.roomCategory.findUnique({
        where: { id: req.body.categoryId },
      });
      if (!category || category.branchId !== targetBranchId) {
        throw new BadRequestError('Room category does not belong to this branch.');
      }

      const room = await prisma.room.create({
        data: {
          branchId: targetBranchId,
          categoryId: category.id,
          roomNumber: req.body.roomNumber.trim(),
          floor: req.body.floor.trim(),
          status: req.body.status ?? 'AVAILABLE',
          maintenanceReason: req.body.maintenanceReason ?? null,
        },
      });

      res.status(201).json(successResponse(room));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Super Admin ONLY: Permanently deletes a physical room if it is not occupied or linked to active bookings.
 * Branch managers can add rooms, but cannot delete them.
 */
opsRouter.delete(
  '/rooms/:id',
  requireRole('super_admin'),
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const room = await prisma.room.findUnique({
        where: { id: req.params.id },
        include: { category: { select: { name: true } } },
      });
      if (!room) throw new NotFoundError('Physical room not found.');

      if (room.status === 'OCCUPIED') {
        throw new ConflictError(
          `Cannot delete Room ${room.roomNumber} while a guest is currently checked in.`
        );
      }

      const activeBookings = await prisma.booking.count({
        where: {
          assignedRoomId: room.id,
          bookingStatus: { in: ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'] },
        },
      });
      if (activeBookings > 0) {
        throw new ConflictError(
          `Cannot delete Room ${room.roomNumber} because it is assigned to ${activeBookings} active booking(s).`
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.room.delete({ where: { id: room.id } });
        await recordAuditLog(tx, {
          branchId: room.branchId,
          module: 'ROOMS',
          action: 'ROOM_DELETED',
          entityType: 'Room',
          entityId: room.id,
          summary: `Deleted Room ${room.roomNumber} from "${room.category.name}"`,
          beforeData: {
            roomNumber: room.roomNumber,
            floor: room.floor,
            categoryId: room.categoryId,
            categoryName: room.category.name,
          },
          staff,
        });
      });

      res.json(successResponse({ deleted: true, id: room.id, roomNumber: room.roomNumber }));
    } catch (err) {
      next(err);
    }
  }
);

opsRouter.patch(
  '/rooms/:id/maintenance',
  requireRole('super_admin', 'branch_manager', 'maintenance_supervisor'),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: toggleRoomMaintenanceSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const room = await prisma.room.findUnique({
        where: { id: req.params.id },
        include: { branch: { select: { slug: true, name: true } } },
      });
      if (!room) throw new NotFoundError('Physical room not found.');
      if (req.scopedBranchId && room.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Physical room not found in your branch.');
      }

      if (req.body.maintenance && room.status === 'OCCUPIED') {
        throw new ConflictError('Cannot place an occupied room into maintenance before check-out.');
      }

      const result = await prisma.$transaction(async (tx) => {
        if (req.body.maintenance) {
          const reason = req.body.maintenanceReason?.trim() || 'Scheduled room maintenance';
          const updatedRoom = await tx.room.update({
            where: { id: room.id },
            data: {
              status: 'MAINTENANCE',
              maintenanceReason: reason,
            },
          });

          // Automatically create a Maintenance Request if none is currently open for this room
          const openExisting = await tx.maintenanceRequest.findFirst({
            where: {
              roomId: room.id,
              status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED'] },
            },
          });

          let maintenanceRequest = openExisting;
          if (!openExisting) {
            const reqNum = generateMaintenanceNumber(room.branch.slug);
            maintenanceRequest = await tx.maintenanceRequest.create({
              data: {
                requestNumber: reqNum,
                branchId: room.branchId,
                roomId: room.id,
                category: 'OTHER',
                title: `Room ${room.roomNumber}: ${reason}`,
                description: `Automatically created when Room ${room.roomNumber} (${room.branch.name}) was placed under maintenance. Issue: ${reason}`,
                priority: 'HIGH',
                status: 'PENDING',
                reportedById: staff.id,
              },
            });

            await createOpsNotification(tx, {
              branchId: room.branchId,
              targetRoles: [
                'super_admin',
                'branch_manager',
                'maintenance_supervisor',
                'maintenance_technician',
                'maintenance',
              ],
              module: 'MAINTENANCE',
              severity: 'WARNING',
              title: `Room ${room.roomNumber} Needs Maintenance (${reqNum})`,
              message: `${staff.fullName} set Room ${room.roomNumber} to Under Maintenance: ${reason}.`,
              entityType: 'MaintenanceRequest',
              entityId: maintenanceRequest.id,
            });

            await recordAuditLog(tx, {
              branchId: room.branchId,
              module: 'MAINTENANCE',
              action: 'AUTO_REQUEST_FROM_ROOM',
              entityType: 'MaintenanceRequest',
              entityId: maintenanceRequest.id,
              summary: `Auto-created maintenance request ${reqNum} for Room ${room.roomNumber}: ${reason}`,
              afterData: { roomId: room.id, roomNumber: room.roomNumber, reason },
              staff,
            });
          }

          return { room: updatedRoom, maintenanceRequest };
        } else {
          // Restoring room to AVAILABLE: check if there is an active uncompleted maintenance task
          const openTasks = await tx.maintenanceRequest.findMany({
            where: {
              roomId: room.id,
              status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED'] },
            },
          });

          const unfinished = openTasks.find((t) =>
            ['PENDING', 'ASSIGNED', 'IN_PROGRESS'].includes(t.status)
          );
          if (unfinished) {
            throw new ConflictError(
              `Room ${room.roomNumber} has an open maintenance request (${unfinished.requestNumber} - ${unfinished.status}). Complete and verify the repair in the Maintenance Dashboard before returning the room to Available.`
            );
          }

          // If there are COMPLETED requests awaiting verification, authorized manager/supervisor verifies them now
          const completedIds = openTasks
            .filter((t) => t.status === 'COMPLETED')
            .map((t) => t.id);
          if (completedIds.length > 0) {
            await tx.maintenanceRequest.updateMany({
              where: { id: { in: completedIds } },
              data: {
                status: 'VERIFIED',
                verifiedById: staff.id,
                verifiedAt: new Date(),
              },
            });
          }

          const updatedRoom = await tx.room.update({
            where: { id: room.id },
            data: {
              status: 'AVAILABLE',
              maintenanceReason: null,
            },
          });

          await recordAuditLog(tx, {
            branchId: room.branchId,
            module: 'ROOMS',
            action: 'ROOM_RESTORED_AVAILABLE',
            entityType: 'Room',
            entityId: room.id,
            summary: `Restored Room ${room.roomNumber} from Maintenance to Available.`,
            staff,
          });

          return { room: updatedRoom, maintenanceRequest: null };
        }
      });

      res.json(successResponse(result.room));
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 3. FRONT DESK / RECEPTION WORKFLOWS (front_desk, branch_manager, super_admin)
// =============================================================================

opsRouter.get(
  '/front-desk/overview',
  requireRole('super_admin', 'branch_manager', 'front_desk'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};

      const [pendingArrivals, inHouseGuests, availableRooms, allRooms, categories] = await Promise.all([
        prisma.booking.findMany({
          where: {
            ...branchFilter,
            bookingStatus: { in: ['CONFIRMED', 'PENDING_PAYMENT'] },
          },
          include: {
            category: { select: { id: true, name: true, basePricePerNight: true } },
            branch: { select: { id: true, name: true } },
          },
          orderBy: { checkInDate: 'asc' },
          take: 100,
        }),
        prisma.booking.findMany({
          where: {
            ...branchFilter,
            bookingStatus: 'CHECKED_IN',
          },
          include: {
            category: { select: { id: true, name: true } },
            assignedRoom: { select: { id: true, roomNumber: true, floor: true, status: true } },
            branch: { select: { id: true, name: true } },
          },
          orderBy: { checkOutDate: 'asc' },
        }),
        prisma.room.findMany({
          where: { ...branchFilter, status: 'AVAILABLE' },
          include: {
            category: { select: { id: true, name: true, basePricePerNight: true } },
          },
          orderBy: { roomNumber: 'asc' },
        }),
        prisma.room.findMany({
          where: branchFilter,
          include: {
            category: { select: { id: true, name: true, basePricePerNight: true } },
          },
          orderBy: { roomNumber: 'asc' },
        }),
        prisma.roomCategory.findMany({
          where: { ...branchFilter, isActive: true },
          orderBy: { basePricePerNight: 'asc' },
        }),
      ]);

      res.json(
        successResponse({
          pendingArrivals: pendingArrivals.map((b) => ({
            ...b,
            totalAmount: Number(b.totalAmount),
          })),
          inHouseGuests: inHouseGuests.map((b) => ({
            ...b,
            totalAmount: Number(b.totalAmount),
          })),
          availableRooms,
          allRooms,
          categories: categories.map((c) => ({
            ...c,
            basePricePerNight: Number(c.basePricePerNight),
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/front-desk/bookings/:id/check-in
 * Assigns an AVAILABLE (clean) physical room from the guest's booked category -> OCCUPIED & CHECKED_IN.
 */
opsRouter.post(
  '/front-desk/bookings/:id/check-in',
  requireRole('super_admin', 'branch_manager', 'front_desk'),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: frontDeskCheckInSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bookingId = req.params.id;
      const { assignedRoomId } = req.body as { assignedRoomId: string };
      const staff = req.staff!;

      const result = await prisma.$transaction(async (tx) => {
        const booking = await tx.booking.findUnique({ where: { id: bookingId } });
        if (!booking) throw new NotFoundError('Reservation not found.');
        if (req.scopedBranchId && booking.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Reservation not found in your branch.');
        }
        if (booking.bookingStatus !== 'CONFIRMED' && booking.bookingStatus !== 'PENDING_PAYMENT') {
          throw new BadRequestError(`Booking in status "${booking.bookingStatus}" cannot be checked in.`);
        }

        const room = await tx.room.findUnique({ where: { id: assignedRoomId } });
        if (!room || room.branchId !== booking.branchId) {
          throw new NotFoundError('Selected physical room not found in this branch.');
        }
        if (room.categoryId !== booking.categoryId) {
          throw new BadRequestError('Assigned physical room must match the guest’s booked room category.');
        }
        if (room.status !== 'AVAILABLE') {
          throw new ConflictError(
            `Room ${room.roomNumber} is currently "${room.status}". Select an AVAILABLE (clean) room.`
          );
        }

        await tx.room.update({
          where: { id: room.id },
          data: { status: 'OCCUPIED' },
        });

        return tx.booking.update({
          where: { id: booking.id },
          data: {
            assignedRoomId: room.id,
            bookingStatus: 'CHECKED_IN',
            checkedInBy: staff.id,
            holdExpiresAt: null,
          },
          include: {
            assignedRoom: true,
            category: true,
          },
        });
      });

      res.json(successResponse({ ...result, totalAmount: Number(result.totalAmount) }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/front-desk/walk-in
 * Registers walk-in guest, assigns clean physical room, records payment, and checks in atomically.
 */
opsRouter.post(
  '/front-desk/walk-in',
  requireRole('super_admin', 'branch_manager', 'front_desk'),
  enforceBranchScope('branchId'),
  validateRequest({ body: walkInBookingSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const branchId = req.scopedBranchId;
      if (!branchId) {
        throw new BadRequestError('branchId is required for walk-in registration.');
      }

      const {
        categoryId,
        assignedRoomId,
        guestName,
        guestEmail,
        guestPhone,
        whatsappNumber,
        checkInDate,
        checkOutDate,
        paymentMethod,
        paymentReference,
      } = req.body;

      const nights = enumerateStayNights(checkInDate, checkOutDate).length;

      const created = await prisma.$transaction(async (tx) => {
        const [branch, room, category] = await Promise.all([
          tx.branch.findUnique({ where: { id: branchId } }),
          tx.room.findUnique({ where: { id: assignedRoomId } }),
          tx.roomCategory.findUnique({ where: { id: categoryId } }),
        ]);

        if (!branch) throw new NotFoundError('Branch not found.');
        if (!category || category.branchId !== branchId) {
          throw new NotFoundError('Room category not found in this branch.');
        }
        if (!room || room.branchId !== branchId || room.categoryId !== categoryId) {
          throw new BadRequestError('Selected room does not belong to the chosen branch/category.');
        }
        if (room.status !== 'AVAILABLE') {
          throw new ConflictError(`Room ${room.roomNumber} is "${room.status}" and unavailable.`);
        }

        const totalAmount = Number(category.basePricePerNight) * nights;
        const lockedAmountPaid = totalAmount;
        const bookingRef = generateBookingRef(branch.slug);
        const paymentStatus = 'PAID';

        await tx.room.update({
          where: { id: room.id },
          data: { status: 'OCCUPIED' },
        });

        const booking = await tx.booking.create({
          data: {
            bookingRef,
            branchId,
            categoryId,
            assignedRoomId: room.id,
            guestName: guestName.trim(),
            guestEmail: (guestEmail || `walkin-${bookingRef.toLowerCase()}@travelviewhotel.com`).trim(),
            guestPhone: guestPhone.trim(),
            whatsappNumber: whatsappNumber || guestPhone.trim(),
            checkInDate: new Date(`${checkInDate}T00:00:00.000Z`),
            checkOutDate: new Date(`${checkOutDate}T00:00:00.000Z`),
            nights,
            totalAmount,
            paymentMethod: 'PAY_AT_HOTEL',
            paymentStatus,
            bookingStatus: 'CHECKED_IN',
            checkedInBy: staff.id,
          },
          include: { assignedRoom: true, category: true },
        });

        if (lockedAmountPaid > 0) {
          await tx.payment.create({
            data: {
              branchId,
              bookingId: booking.id,
              amount: lockedAmountPaid,
              method: paymentMethod,
              reference: paymentReference?.trim() || `WLK_${bookingRef}_${Date.now()}`,
              status: 'SUCCESS',
              verifiedAt: new Date(),
              recordedBy: staff.id,
            },
          });
        }

        return booking;
      });

      res.status(201).json(successResponse({ ...created, totalAmount: Number(created.totalAmount) }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/front-desk/bookings/:id/check-out
 * Checks guest out -> flips assigned room to DIRTY -> automatically triggers Housekeeping DIRTY_ALERT!
 */
opsRouter.post(
  '/front-desk/bookings/:id/check-out',
  requireRole('super_admin', 'branch_manager', 'front_desk'),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bookingId = req.params.id;
      const staff = req.staff!;

      const result = await prisma.$transaction(async (tx) => {
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: { assignedRoom: true },
        });

        if (!booking) throw new NotFoundError('Reservation not found.');
        if (req.scopedBranchId && booking.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Reservation not found in your branch.');
        }
        if (booking.bookingStatus !== 'CHECKED_IN') {
          throw new BadRequestError('Only currently checked-in bookings can be checked out.');
        }

        const updatedBooking = await tx.booking.update({
          where: { id: booking.id },
          data: {
            bookingStatus: 'CHECKED_OUT',
            checkedOutBy: staff.id,
          },
        });

        let housekeepingLog = null;
        if (booking.assignedRoomId) {
          await tx.room.update({
            where: { id: booking.assignedRoomId },
            data: { status: 'DIRTY' },
          });

          housekeepingLog = await tx.housekeepingLog.create({
            data: {
              branchId: booking.branchId,
              roomId: booking.assignedRoomId,
              bookingId: booking.id,
              status: 'DIRTY_ALERT',
              triggeredAt: new Date(),
            },
          });
        }

        return { booking: updatedBooking, housekeepingLog };
      });

      res.json(successResponse(result));
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 4. HOUSEKEEPING QUEUE & ONE-TAP CLEAN (housekeeping, branch_manager, super_admin)
// =============================================================================

opsRouter.get(
  '/housekeeping/queue',
  requireRole('super_admin', 'branch_manager', 'housekeeping'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};

      const [activeLogs, recentCleaned] = await Promise.all([
        prisma.housekeepingLog.findMany({
          where: {
            ...branchFilter,
            status: { in: ['DIRTY_ALERT', 'IN_PROGRESS'] },
          },
          include: {
            room: {
              include: { category: { select: { name: true } } },
            },
            booking: { select: { bookingRef: true, guestName: true } },
            branch: { select: { name: true } },
          },
          orderBy: { triggeredAt: 'asc' },
        }),
        prisma.housekeepingLog.findMany({
          where: { ...branchFilter, status: 'CLEANED' },
          include: {
            room: { select: { roomNumber: true, floor: true } },
            cleanedStaff: { select: { fullName: true } },
          },
          orderBy: { cleanedAt: 'desc' },
          take: 20,
        }),
      ]);

      res.json(
        successResponse({
          pendingCount: activeLogs.length,
          queue: activeLogs,
          recentCleaned,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

opsRouter.patch(
  '/housekeeping/:id/clean',
  requireRole('super_admin', 'branch_manager', 'housekeeping'),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const logId = req.params.id;
      const staff = req.staff!;

      const updated = await prisma.$transaction(async (tx) => {
        const log = await tx.housekeepingLog.findUnique({ where: { id: logId } });
        if (!log) throw new NotFoundError('Housekeeping alert not found.');
        if (req.scopedBranchId && log.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Housekeeping alert not found in your branch.');
        }

        const cleanedLog = await tx.housekeepingLog.update({
          where: { id: log.id },
          data: {
            status: 'CLEANED',
            cleanedBy: staff.id,
            cleanedAt: new Date(),
          },
          include: { room: true },
        });

        // Automatically flip physical room status from DIRTY -> AVAILABLE
        await tx.room.update({
          where: { id: log.roomId },
          data: { status: 'AVAILABLE' },
        });

        return cleanedLog;
      });

      res.json(successResponse(updated));
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 5. ACCOUNTS / FINANCE LEDGER (accounts, branch_manager, corporate_viewer, super_admin)
// =============================================================================

opsRouter.get(
  '/accounts/ledger',
  requireRole('super_admin', 'corporate_viewer', 'branch_manager', 'accounts'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const method = typeof req.query.method === 'string' && req.query.method !== 'ALL' ? req.query.method : undefined;

      const payments = await prisma.payment.findMany({
        where: {
          ...branchFilter,
          ...(method ? { method: method as 'PAYSTACK' | 'POS' | 'BANK_TRANSFER' | 'CASH' } : {}),
        },
        include: {
          branch: { select: { id: true, name: true, slug: true } },
          booking: {
            select: {
              bookingRef: true,
              guestName: true,
              guestEmail: true,
              checkInDate: true,
              checkOutDate: true,
              bookingStatus: true,
              category: { select: { name: true } },
            },
          },
          recordedStaff: { select: { fullName: true } },
        },
        orderBy: [{ verifiedAt: 'desc' }, { id: 'desc' }],
        take: 250,
      });

      const totalsByMethod: Record<string, number> = {
        PAYSTACK: 0,
        POS: 0,
        BANK_TRANSFER: 0,
        CASH: 0,
      };
      let totalVerifiedRevenue = 0;

      const serialized = payments.map((p) => {
        const amt = Number(p.amount);
        if (p.status === 'SUCCESS') {
          totalVerifiedRevenue += amt;
          totalsByMethod[p.method] = (totalsByMethod[p.method] || 0) + amt;
        }
        return {
          ...p,
          amount: amt,
        };
      });

      res.json(
        successResponse({
          totalVerifiedRevenue,
          totalsByMethod,
          transactions: serialized,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
