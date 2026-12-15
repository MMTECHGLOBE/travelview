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
} from '@citystar/shared';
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
import { successResponse } from '../utils/api-response';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';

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

      // Bidirectional sync: mirror the category's primary uploaded photo onto any matching
      // Homepage Showroom Featured Grid card so the exact same image appears everywhere.
      const primaryUploaded = updated.images.find((u) => !isStockPlaceholderImage(u));
      if (primaryUploaded) {
        try {
          const WEBSITE_CMS_KEY = 'travelview_website_cms';
          const row = await prisma.siteSetting.findUnique({ where: { key: WEBSITE_CMS_KEY } });
          const cms = normalizeSiteSettings(row?.value);
          let changed = false;
          const updatedShowcase = cms.editorialShowcase.map((tile) => {
            const parsed = parseCategoryHref(tile.href);
            if (
              parsed &&
              parsed.branchSlug === existing.branch.slug.toLowerCase() &&
              parsed.categorySlug === existing.slug.toLowerCase()
            ) {
              changed = true;
              return { ...tile, image: primaryUploaded };
            }
            return tile;
          });

          if (changed) {
            await prisma.siteSetting.upsert({
              where: { key: WEBSITE_CMS_KEY },
              update: {
                value: { ...cms, editorialShowcase: updatedShowcase } as unknown as object,
                updatedBy: req.staff?.id ?? null,
              },
              create: {
                key: WEBSITE_CMS_KEY,
                value: { ...cms, editorialShowcase: updatedShowcase } as unknown as object,
                updatedBy: req.staff?.id ?? null,
              },
            });
          }
        } catch (syncErr) {
          console.warn('[Ops:Category] Failed to sync primary photo to homepage CMS:', syncErr);
        }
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

opsRouter.patch(
  '/rooms/:id/maintenance',
  requireRole('super_admin', 'branch_manager'),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: toggleRoomMaintenanceSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const room = await prisma.room.findUnique({ where: { id: req.params.id } });
      if (!room) throw new NotFoundError('Physical room not found.');
      if (req.scopedBranchId && room.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Physical room not found in your branch.');
      }

      if (req.body.maintenance && room.status === 'OCCUPIED') {
        throw new ConflictError('Cannot place an occupied room into maintenance before check-out.');
      }

      const updated = await prisma.room.update({
        where: { id: room.id },
        data: {
          status: req.body.maintenance ? 'MAINTENANCE' : 'AVAILABLE',
          maintenanceReason: req.body.maintenance ? req.body.maintenanceReason || 'Scheduled maintenance' : null,
        },
      });

      res.json(successResponse(updated));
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
        amountPaid,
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
        const bookingRef = generateBookingRef(branch.slug);
        const paymentStatus =
          amountPaid >= totalAmount ? 'PAID' : amountPaid > 0 ? 'PARTIAL' : 'PENDING';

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

        if (amountPaid > 0) {
          await tx.payment.create({
            data: {
              branchId,
              bookingId: booking.id,
              amount: amountPaid,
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

// =============================================================================
// 6. EXECUTIVE OPERATIONS COMMAND CENTRE (REAL-TIME DB ANALYTICS)
// =============================================================================

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseDateParam(val: unknown): Date | null {
  if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return null;
  const parsed = new Date(`${val.trim()}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

opsRouter.get(
  '/command-center',
  requireRole('super_admin', 'corporate_viewer', 'branch_manager', 'front_desk', 'accounts'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const todayIso = toIsoDate(new Date());
      const todayStart = new Date(`${todayIso}T00:00:00.000Z`);
      const todayEnd = new Date(`${todayIso}T23:59:59.999Z`);

      const preset = typeof req.query.preset === 'string' ? req.query.preset : '30d';
      let rangeEnd = parseDateParam(req.query.endDate) ?? todayStart;
      let rangeStart = parseDateParam(req.query.startDate);

      if (!rangeStart) {
        if (preset === 'today') {
          rangeStart = new Date(todayStart);
          rangeEnd = new Date(todayStart);
        } else if (preset === '7d') {
          rangeStart = new Date(rangeEnd.getTime() - 6 * 86_400_000);
        } else {
          rangeStart = new Date(rangeEnd.getTime() - 29 * 86_400_000);
        }
      }

      if (rangeStart.getTime() > rangeEnd.getTime()) {
        const tmp = rangeStart;
        rangeStart = rangeEnd;
        rangeEnd = tmp;
      }

      // Clamp to max 365 days for safe chart bucketing
      const maxSpanMs = 365 * 86_400_000;
      if (rangeEnd.getTime() - rangeStart.getTime() > maxSpanMs) {
        rangeStart = new Date(rangeEnd.getTime() - maxSpanMs);
      }

      const rangeEndInclusive = new Date(`${toIsoDate(rangeEnd)}T23:59:59.999Z`);
      const spanDays = Math.max(
        1,
        Math.round((rangeEnd.getTime() - rangeStart.getTime()) / 86_400_000) + 1
      );
      const prevEnd = new Date(rangeStart.getTime() - 1);
      const prevStart = new Date(rangeStart.getTime() - spanDays * 86_400_000);

      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const branchWhere = req.scopedBranchId ? { id: req.scopedBranchId } : {};

      const [
        branches,
        rooms,
        rangePayments,
        previousPayments,
        rangeBookings,
        overlappingBookings,
        pendingBookings,
        todaysArrivalsRaw,
        todaysDeparturesRaw,
        recentReservationsRaw,
        recentPaymentsRaw,
      ] = await Promise.all([
        prisma.branch.findMany({
          where: branchWhere,
          include: {
            departments: { where: { isActive: true }, select: { id: true } },
            rooms: { select: { id: true, status: true } },
            payments: {
              where: {
                status: 'SUCCESS',
                verifiedAt: { gte: rangeStart, lte: rangeEndInclusive },
              },
              select: { amount: true },
            },
            bookings: {
              where: { bookingStatus: { in: ['CONFIRMED', 'CHECKED_IN'] } },
              select: { id: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.room.findMany({
          where: branchFilter,
          select: { id: true, status: true, branchId: true },
        }),
        prisma.payment.findMany({
          where: {
            ...branchFilter,
            status: 'SUCCESS',
            verifiedAt: { gte: rangeStart, lte: rangeEndInclusive },
          },
          select: { amount: true, method: true, verifiedAt: true },
        }),
        prisma.payment.aggregate({
          where: {
            ...branchFilter,
            status: 'SUCCESS',
            verifiedAt: { gte: prevStart, lte: prevEnd },
          },
          _sum: { amount: true },
        }),
        prisma.booking.findMany({
          where: {
            ...branchFilter,
            createdAt: { gte: rangeStart, lte: rangeEndInclusive },
            bookingStatus: { notIn: ['CANCELLED', 'EXPIRED'] },
          },
          select: {
            id: true,
            paymentMethod: true,
            guestEmail: true,
            checkedInBy: true,
            totalAmount: true,
            payments: { select: { reference: true }, take: 2 },
          },
        }),
        prisma.booking.findMany({
          where: {
            ...branchFilter,
            bookingStatus: { in: ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT'] },
            checkInDate: { lte: rangeEnd },
            checkOutDate: { gt: rangeStart },
          },
          select: { checkInDate: true, checkOutDate: true },
        }),
        prisma.booking.findMany({
          where: {
            ...branchFilter,
            bookingStatus: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
          },
          select: { id: true, bookingStatus: true },
        }),
        prisma.booking.findMany({
          where: {
            ...branchFilter,
            checkInDate: { gte: todayStart, lte: todayEnd },
            bookingStatus: { in: ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN'] },
          },
          include: {
            branch: { select: { id: true, name: true } },
            category: { select: { id: true, name: true } },
            assignedRoom: { select: { roomNumber: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        prisma.booking.findMany({
          where: {
            ...branchFilter,
            checkOutDate: { gte: todayStart, lte: todayEnd },
            bookingStatus: { in: ['CHECKED_IN', 'CHECKED_OUT'] },
          },
          include: {
            branch: { select: { id: true, name: true } },
            category: { select: { id: true, name: true } },
            assignedRoom: { select: { roomNumber: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
        prisma.booking.findMany({
          where: {
            ...branchFilter,
            createdAt: { gte: rangeStart, lte: rangeEndInclusive },
          },
          include: {
            branch: { select: { id: true, name: true } },
            category: { select: { id: true, name: true } },
            assignedRoom: { select: { roomNumber: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        prisma.payment.findMany({
          where: {
            ...branchFilter,
            verifiedAt: { gte: rangeStart, lte: rangeEndInclusive },
          },
          include: {
            branch: { select: { id: true, name: true } },
            booking: {
              select: {
                bookingRef: true,
                guestName: true,
                category: { select: { name: true } },
              },
            },
          },
          orderBy: [{ verifiedAt: 'desc' }, { id: 'desc' }],
          take: 10,
        }),
      ]);

      // Room Distribution & Real-Time Occupancy
      const totalRooms = rooms.length;
      const availableRooms = rooms.filter((r) => r.status === 'AVAILABLE').length;
      const occupiedRooms = rooms.filter((r) => r.status === 'OCCUPIED').length;
      const dirtyRooms = rooms.filter((r) => r.status === 'DIRTY').length;
      const maintenanceRooms = rooms.filter((r) => r.status === 'MAINTENANCE').length;
      const operationalRooms = Math.max(0, totalRooms - maintenanceRooms);
      const occupancyRate =
        operationalRooms > 0 ? Math.round((occupiedRooms / operationalRooms) * 1000) / 10 : 0;

      // Revenue Totals & Delta
      const totalRevenue = rangePayments.reduce((sum, p) => sum + Number(p.amount), 0);
      const previousRevenue = Number(previousPayments._sum.amount ?? 0);
      const revenueChangePct =
        previousRevenue > 0
          ? Math.round(((totalRevenue - previousRevenue) / previousRevenue) * 1000) / 10
          : null;

      // Daily Revenue & Occupancy Series
      const dayKeys: string[] = [];
      for (let i = 0; i < spanDays; i++) {
        dayKeys.push(toIsoDate(new Date(rangeStart.getTime() + i * 86_400_000)));
      }

      const revenueMap = new Map<string, { revenue: number; transactions: number }>();
      for (const dk of dayKeys) {
        revenueMap.set(dk, { revenue: 0, transactions: 0 });
      }
      for (const p of rangePayments) {
        if (!p.verifiedAt) continue;
        const dk = toIsoDate(p.verifiedAt);
        const bucket = revenueMap.get(dk);
        if (bucket) {
          bucket.revenue += Number(p.amount);
          bucket.transactions += 1;
        }
      }

      const formatShortLabel = (iso: string) => {
        const dt = new Date(`${iso}T00:00:00.000Z`);
        return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      };

      const revenueSeries = dayKeys.map((dk) => {
        const b = revenueMap.get(dk)!;
        return {
          date: dk,
          label: formatShortLabel(dk),
          revenue: Math.round(b.revenue),
          transactions: b.transactions,
        };
      });

      const occupancySeries = dayKeys.map((dk) => {
        if (dk === todayIso) {
          return {
            date: dk,
            label: formatShortLabel(dk),
            occupancyRate,
            occupiedRooms,
            operationalRooms,
          };
        }
        const dayMs = new Date(`${dk}T00:00:00.000Z`).getTime();
        let activeForDay = 0;
        for (const bk of overlappingBookings) {
          const ci = bk.checkInDate.getTime();
          const co = bk.checkOutDate.getTime();
          if (ci <= dayMs && dayMs < co) {
            activeForDay += 1;
          }
        }
        const cappedOccupied = Math.min(operationalRooms, activeForDay);
        const rate =
          operationalRooms > 0 ? Math.round((cappedOccupied / operationalRooms) * 1000) / 10 : 0;
        return {
          date: dk,
          label: formatShortLabel(dk),
          occupancyRate: rate,
          occupiedRooms: cappedOccupied,
          operationalRooms,
        };
      });

      // Booking Sources Breakdown
      const sourceBuckets = {
        online_paystack: { key: 'online_paystack', label: 'Direct Online (Paystack)', count: 0, revenue: 0 },
        website_pay_at_hotel: { key: 'website_pay_at_hotel', label: 'Website (Pay at Hotel)', count: 0, revenue: 0 },
        front_desk_walkin: { key: 'front_desk_walkin', label: 'Front Desk Walk-In', count: 0, revenue: 0 },
      };

      for (const bk of rangeBookings) {
        const amt = Number(bk.totalAmount);
        const hasWalkInRef = bk.payments.some((p) => p.reference.startsWith('WLK_'));
        const isWalkIn =
          hasWalkInRef ||
          bk.guestEmail.toLowerCase().startsWith('walkin-') ||
          (bk.paymentMethod === 'PAY_AT_HOTEL' && Boolean(bk.checkedInBy));

        if (bk.paymentMethod === 'PAYSTACK') {
          sourceBuckets.online_paystack.count += 1;
          sourceBuckets.online_paystack.revenue += amt;
        } else if (isWalkIn) {
          sourceBuckets.front_desk_walkin.count += 1;
          sourceBuckets.front_desk_walkin.revenue += amt;
        } else {
          sourceBuckets.website_pay_at_hotel.count += 1;
          sourceBuckets.website_pay_at_hotel.revenue += amt;
        }
      }

      const totalSourceBookings = Math.max(1, rangeBookings.length);
      const bookingSources = Object.values(sourceBuckets).map((s) => ({
        ...s,
        percentage: rangeBookings.length > 0 ? Math.round((s.count / totalSourceBookings) * 100) : 0,
      }));

      // Branch Breakdown
      const branchStats = branches.map((b) => {
        const bTotal = b.rooms.length;
        const bOcc = b.rooms.filter((r) => r.status === 'OCCUPIED').length;
        const bAvail = b.rooms.filter((r) => r.status === 'AVAILABLE').length;
        const bDirty = b.rooms.filter((r) => r.status === 'DIRTY').length;
        const bMaint = b.rooms.filter((r) => r.status === 'MAINTENANCE').length;
        const bOps = Math.max(0, bTotal - bMaint);
        return {
          id: b.id,
          name: b.name,
          slug: b.slug,
          state: b.state,
          isActive: b.isActive,
          departmentsCount: b.departments.length,
          totalRooms: bTotal,
          availableRooms: bAvail,
          occupiedRooms: bOcc,
          dirtyRooms: bDirty,
          maintenanceRooms: bMaint,
          occupancyRate: bOps > 0 ? Math.round((bOcc / bOps) * 1000) / 10 : 0,
          revenue: b.payments.reduce((sum, p) => sum + Number(p.amount), 0),
          activeBookings: b.bookings.length,
        };
      });

      const serializeBookingItem = (b: {
        id: string;
        bookingRef: string;
        guestName: string;
        guestEmail: string;
        guestPhone: string;
        checkInDate: Date;
        checkOutDate: Date;
        nights: number;
        totalAmount: unknown;
        paymentMethod: string;
        paymentStatus: string;
        bookingStatus: string;
        createdAt: Date;
        branch: { id: string; name: string };
        category: { id: string; name: string };
        assignedRoom: { roomNumber: string } | null;
      }) => ({
        id: b.id,
        bookingRef: b.bookingRef,
        guestName: b.guestName,
        guestEmail: b.guestEmail,
        guestPhone: b.guestPhone,
        checkInDate: toIsoDate(b.checkInDate),
        checkOutDate: toIsoDate(b.checkOutDate),
        nights: b.nights,
        totalAmount: Number(b.totalAmount),
        paymentMethod: b.paymentMethod,
        paymentStatus: b.paymentStatus,
        bookingStatus: b.bookingStatus,
        createdAt: b.createdAt.toISOString(),
        branchName: b.branch.name,
        categoryName: b.category.name,
        assignedRoomNumber: b.assignedRoom?.roomNumber ?? null,
      });

      const pendingPaymentCount = pendingBookings.filter((b) => b.bookingStatus === 'PENDING_PAYMENT').length;
      const confirmedUpcomingCount = pendingBookings.filter((b) => b.bookingStatus === 'CONFIRMED').length;

      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json(
        successResponse({
          range: {
            startDate: toIsoDate(rangeStart),
            endDate: toIsoDate(rangeEnd),
            days: spanDays,
          },
          hotelStatus: {
            activeBranches: branches.filter((b) => b.isActive).length,
            totalBranches: branches.length,
            operationalRooms,
            totalRooms,
            liveCheckInsToday: todaysArrivalsRaw.filter((b) => b.bookingStatus === 'CHECKED_IN').length,
          },
          kpis: {
            totalRevenue,
            previousRevenue,
            revenueChangePct,
            paymentsCount: rangePayments.length,
            occupancyRate,
            availableRooms,
            occupiedRooms,
            dirtyRooms,
            maintenanceRooms,
            totalRooms,
            pendingReservations: pendingBookings.length,
            pendingPaymentCount,
            confirmedUpcomingCount,
            todaysCheckIns: todaysArrivalsRaw.length,
            todaysCheckedInCount: todaysArrivalsRaw.filter((b) => b.bookingStatus === 'CHECKED_IN').length,
            todaysDeparturesCount: todaysDeparturesRaw.length,
          },
          revenueSeries,
          occupancySeries,
          bookingSources,
          roomDistribution: {
            available: availableRooms,
            occupied: occupiedRooms,
            dirty: dirtyRooms,
            maintenance: maintenanceRooms,
            total: totalRooms,
          },
          todaysArrivals: todaysArrivalsRaw.map(serializeBookingItem),
          todaysDepartures: todaysDeparturesRaw.map(serializeBookingItem),
          recentReservations: recentReservationsRaw.map(serializeBookingItem),
          recentPayments: recentPaymentsRaw.map((p) => ({
            id: p.id,
            reference: p.reference,
            amount: Number(p.amount),
            method: p.method,
            status: p.status,
            verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
            branchName: p.branch.name,
            bookingRef: p.booking.bookingRef,
            guestName: p.booking.guestName,
            categoryName: p.booking.category.name,
          })),
          branches: branchStats,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 7. RESERVATIONS REGISTRY & GUEST DIRECTORY (REAL DATABASE VIEWS)
// =============================================================================

opsRouter.get(
  '/bookings',
  requireRole('super_admin', 'corporate_viewer', 'branch_manager', 'front_desk', 'accounts'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const startDate = parseDateParam(req.query.startDate);
      const endDate = parseDateParam(req.query.endDate);

      const bookings = await prisma.booking.findMany({
        where: {
          ...branchFilter,
          ...(status
            ? {
                bookingStatus: status as
                  | 'PENDING_PAYMENT'
                  | 'CONFIRMED'
                  | 'CHECKED_IN'
                  | 'CHECKED_OUT'
                  | 'CANCELLED'
                  | 'EXPIRED',
              }
            : {}),
          ...(startDate || endDate
            ? {
                checkInDate: {
                  ...(startDate ? { gte: startDate } : {}),
                  ...(endDate ? { lte: new Date(`${toIsoDate(endDate)}T23:59:59.999Z`) } : {}),
                },
              }
            : {}),
          ...(search
            ? {
                OR: [
                  { bookingRef: { contains: search, mode: 'insensitive' } },
                  { guestName: { contains: search, mode: 'insensitive' } },
                  { guestEmail: { contains: search, mode: 'insensitive' } },
                  { guestPhone: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: {
          branch: { select: { id: true, name: true, slug: true } },
          category: { select: { id: true, name: true } },
          assignedRoom: { select: { id: true, roomNumber: true, floor: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      });

      res.json(
        successResponse(
          bookings.map((b) => ({
            id: b.id,
            bookingRef: b.bookingRef,
            branchId: b.branchId,
            branchName: b.branch.name,
            categoryId: b.categoryId,
            categoryName: b.category.name,
            assignedRoomNumber: b.assignedRoom?.roomNumber ?? null,
            guestName: b.guestName,
            guestEmail: b.guestEmail,
            guestPhone: b.guestPhone,
            whatsappNumber: b.whatsappNumber,
            checkInDate: toIsoDate(b.checkInDate),
            checkOutDate: toIsoDate(b.checkOutDate),
            nights: b.nights,
            totalAmount: Number(b.totalAmount),
            paymentMethod: b.paymentMethod,
            paymentStatus: b.paymentStatus,
            bookingStatus: b.bookingStatus,
            createdAt: b.createdAt.toISOString(),
          }))
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

opsRouter.get(
  '/guests',
  requireRole('super_admin', 'corporate_viewer', 'branch_manager', 'front_desk'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

      const bookings = await prisma.booking.findMany({
        where: branchFilter,
        include: {
          branch: { select: { name: true } },
          category: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 500,
      });

      const guestMap = new Map<
        string,
        {
          id: string;
          guestName: string;
          guestEmail: string;
          guestPhone: string;
          whatsappNumber: string | null;
          totalStays: number;
          totalNights: number;
          totalSpend: number;
          lastCheckIn: string;
          lastBranchName: string;
          lastCategoryName: string;
          currentStatus: 'IN_HOUSE' | 'UPCOMING' | 'PAST';
          isVip: boolean;
        }
      >();

      for (const b of bookings) {
        const key = (b.guestEmail || b.guestPhone).trim().toLowerCase();
        const existing = guestMap.get(key);
        const isCountedStay = b.bookingStatus !== 'CANCELLED' && b.bookingStatus !== 'EXPIRED';
        const spend = b.paymentStatus === 'PAID' || b.bookingStatus === 'CHECKED_IN' || b.bookingStatus === 'CHECKED_OUT'
          ? Number(b.totalAmount)
          : 0;
        const statusRank =
          b.bookingStatus === 'CHECKED_IN'
            ? 'IN_HOUSE'
            : b.bookingStatus === 'CONFIRMED' || b.bookingStatus === 'PENDING_PAYMENT'
            ? 'UPCOMING'
            : 'PAST';

        if (!existing) {
          guestMap.set(key, {
            id: key,
            guestName: b.guestName,
            guestEmail: b.guestEmail,
            guestPhone: b.guestPhone,
            whatsappNumber: b.whatsappNumber,
            totalStays: isCountedStay ? 1 : 0,
            totalNights: isCountedStay ? b.nights : 0,
            totalSpend: spend,
            lastCheckIn: toIsoDate(b.checkInDate),
            lastBranchName: b.branch.name,
            lastCategoryName: b.category.name,
            currentStatus: statusRank,
            isVip: spend >= 200_000,
          });
        } else {
          if (isCountedStay) {
            existing.totalStays += 1;
            existing.totalNights += b.nights;
          }
          existing.totalSpend += spend;
          if (statusRank === 'IN_HOUSE' || (statusRank === 'UPCOMING' && existing.currentStatus === 'PAST')) {
            existing.currentStatus = statusRank;
          }
          existing.isVip = existing.totalStays >= 2 || existing.totalSpend >= 200_000;
        }
      }

      let guests = Array.from(guestMap.values());
      if (search) {
        guests = guests.filter(
          (g) =>
            g.guestName.toLowerCase().includes(search) ||
            g.guestEmail.toLowerCase().includes(search) ||
            g.guestPhone.toLowerCase().includes(search)
        );
      }

      guests.sort((a, b) => b.totalSpend - a.totalSpend || b.totalStays - a.totalStays);
      res.json(successResponse(guests));
    } catch (err) {
      next(err);
    }
  }
);
