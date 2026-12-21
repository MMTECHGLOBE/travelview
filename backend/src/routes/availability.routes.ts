import { Router, Request, Response, NextFunction } from 'express';
import { availabilityQuerySchema, uuidSchema } from '@travelview/shared';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { validateRequest } from '../middleware/validate.middleware';
import { calculateCategoryAvailability } from '../services/availability.service';
import { successResponse } from '../utils/api-response';
import { BadRequestError, NotFoundError } from '../utils/errors';

export const availabilityRouter = Router();

const calendarQuerySchema = z.object({
  branchId: uuidSchema,
  categoryId: uuidSchema,
  days: z.coerce.number().int().min(7).max(90).default(45),
});

/**
 * GET /api/availability
 * Returns room categories for a branch along with exact real-time remaining room counts
 * across every night in [checkIn, checkOut). Never exposes physical room numbers to guests.
 */
availabilityRouter.get(
  '/',
  validateRequest({ query: availabilityQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { branchId, branchSlug, categoryId, checkIn, checkOut, guests } = req.query as unknown as {
        branchId?: string;
        branchSlug?: string;
        categoryId?: string;
        checkIn: string;
        checkOut: string;
        guests: number;
      };

      let resolvedBranchId = branchId;
      if (!resolvedBranchId && branchSlug) {
        const branch = await prisma.branch.findUnique({
          where: { slug: branchSlug.toLowerCase() },
          select: { id: true, isActive: true },
        });
        if (!branch || !branch.isActive) {
          throw new NotFoundError(`Active branch "${branchSlug}" not found.`);
        }
        resolvedBranchId = branch.id;
      }

      if (!resolvedBranchId) {
        throw new BadRequestError('Either branchId or branchSlug is required.');
      }

      const categories = await prisma.roomCategory.findMany({
        where: {
          branchId: resolvedBranchId,
          isActive: true,
          maxGuests: { gte: guests },
          ...(categoryId ? { id: categoryId } : {}),
        },
        orderBy: { basePricePerNight: 'asc' },
      });

      const results = await Promise.all(
        categories.map(async (cat) => {
          const avail = await calculateCategoryAvailability(prisma, {
            branchId: resolvedBranchId!,
            categoryId: cat.id,
            checkIn,
            checkOut,
          });
          return {
            id: cat.id,
            branchId: cat.branchId,
            name: cat.name,
            slug: cat.slug,
            description: cat.description,
            basePricePerNight: Number(cat.basePricePerNight),
            maxGuests: cat.maxGuests,
            amenities: Array.isArray(cat.amenities) ? cat.amenities : [],
            images: cat.images,
            totalOperationalRooms: avail.totalOperationalRooms,
            availableCount: avail.availableCount,
            isAvailable: avail.isAvailable,
          };
        })
      );

      res.json(
        successResponse({
          branchId: resolvedBranchId,
          checkIn,
          checkOut,
          guests,
          categories: results,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/availability/calendar
 * Returns day-by-day availability and soldOutDates array for frontend date picker blocking.
 */
availabilityRouter.get(
  '/calendar',
  validateRequest({ query: calendarQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { branchId, categoryId, days } = req.query as unknown as {
        branchId: string;
        categoryId: string;
        days: number;
      };

      const start = new Date();
      const startStr = start.toISOString().slice(0, 10);
      const end = new Date(start.getTime() + days * 86_400_000);
      const endStr = end.toISOString().slice(0, 10);

      const avail = await calculateCategoryAvailability(prisma, {
        branchId,
        categoryId,
        checkIn: startStr,
        checkOut: endStr,
      });

      const soldOutDates = avail.dailyBreakdown
        .filter((d) => d.available <= 0)
        .map((d) => d.date);

      res.json(
        successResponse({
          branchId,
          categoryId,
          totalOperationalRooms: avail.totalOperationalRooms,
          soldOutDates,
          days: avail.dailyBreakdown,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
