import { Router, Request, Response, NextFunction } from 'express';
import { createBookingSchema } from '@travelview/shared';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { authenticateJwt, optionalAuthenticateJwt } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { createRateLimiter } from '../middleware/rate-limit.middleware';
import {
  acquireCategoryAdvisoryLock,
  calculateCategoryAvailability,
  enumerateStayNights,
  generateBookingRef,
} from '../services/availability.service';
import { initializePaystackPayment } from '../services/paystack.service';
import { notificationService } from '../services/notifications';
import { successResponse } from '../utils/api-response';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';

export const bookingsRouter = Router();

const bookingRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 40,
});

const lookupQuerySchema = z.object({
  ref: z.string().max(40).optional(),
  contact: z.string().min(4).max(180),
});

const cancelBodySchema = z.object({
  contact: z.string().min(4).max(180),
});

const modifyBookingBodySchema = z
  .object({
    contact: z.string().min(4).max(180),
    guestName: z.string().min(2).max(120).optional(),
    guestEmail: z.string().email().max(150).optional(),
    guestPhone: z.string().min(7).max(30).optional(),
    whatsappNumber: z.string().min(7).max(30).optional().nullable(),
    checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD required').optional(),
    checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD required').optional(),
  })
  .refine(
    (d) => {
      if (d.checkInDate && d.checkOutDate) {
        return new Date(d.checkOutDate) > new Date(d.checkInDate);
      }
      return true;
    },
    { message: 'Check-out date must be strictly after check-in date', path: ['checkOutDate'] }
  );

/**
 * POST /api/bookings
 * Category-based transactional reservation with PostgreSQL advisory lock & 10-min hold for Paystack.
 * Supports both authenticated customers and guest checkout.
 */
bookingsRouter.post(
  '/',
  bookingRateLimiter,
  optionalAuthenticateJwt,
  validateRequest({ body: createBookingSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        branchId,
        categoryId,
        guestName,
        guestEmail,
        guestPhone,
        whatsappNumber,
        checkInDate,
        checkOutDate,
        paymentMethod,
      } = req.body;

      const nights = enumerateStayNights(checkInDate, checkOutDate).length;
      if (nights < 1) {
        throw new BadRequestError('Stay must be at least 1 night.');
      }

      // Fetch branch & category first
      const [branch, category] = await Promise.all([
        prisma.branch.findUnique({ where: { id: branchId } }),
        prisma.roomCategory.findUnique({ where: { id: categoryId } }),
      ]);

      if (!branch || !branch.isActive) {
        throw new NotFoundError('Selected hotel branch is unavailable.');
      }
      if (!category || !category.isActive || category.branchId !== branch.id) {
        throw new NotFoundError('Selected room category does not belong to this branch.');
      }

      const policies = (branch.policies as Record<string, unknown>) || {};
      if (paymentMethod === 'PAY_AT_HOTEL' && policies.allowPayAtHotel === false) {
        throw new BadRequestError(
          'Pay at Hotel is disabled by this branch policy. Please complete online payment via Paystack.'
        );
      }

      const totalAmount = Number(category.basePricePerNight) * nights;
      const isPaystack = paymentMethod === 'PAYSTACK';
      const holdExpiresAt = isPaystack ? new Date(Date.now() + 10 * 60 * 1000) : null;

      // Transactional anti-double-booking reservation with PostgreSQL advisory lock
      const createdBooking = await prisma.$transaction(async (tx) => {
        await acquireCategoryAdvisoryLock(tx, branch.id, category.id);

        const avail = await calculateCategoryAvailability(tx, {
          branchId: branch.id,
          categoryId: category.id,
          checkIn: checkInDate,
          checkOut: checkOutDate,
        });

        if (!avail.isAvailable || avail.availableCount <= 0) {
          throw new ConflictError(
            `All ${category.name} rooms at ${branch.name} are sold out for one or more nights in your selected range.`,
            'CATEGORY_SOLD_OUT'
          );
        }

        const bookingRef = generateBookingRef(branch.slug);

        return tx.booking.create({
          data: {
            bookingRef,
            branchId: branch.id,
            categoryId: category.id,
            assignedRoomId: null, // NEVER assigned online; Front Desk assigns at check-in
            customerId: req.authUser?.id ?? null,
            guestName: guestName.trim(),
            guestEmail: guestEmail.trim().toLowerCase(),
            guestPhone: guestPhone.trim(),
            whatsappNumber: whatsappNumber ? whatsappNumber.trim() : guestPhone.trim(),
            checkInDate: new Date(`${checkInDate}T00:00:00.000Z`),
            checkOutDate: new Date(`${checkOutDate}T00:00:00.000Z`),
            nights,
            totalAmount,
            paymentMethod,
            paymentStatus: 'PENDING',
            bookingStatus: isPaystack ? 'PENDING_PAYMENT' : 'CONFIRMED',
            holdExpiresAt,
          },
          include: {
            branch: { select: { id: true, name: true, slug: true, state: true, address: true, phone: true } },
            category: { select: { id: true, name: true, slug: true, basePricePerNight: true } },
          },
        });
      });

      let paystack: { authorizationUrl: string; reference: string; simulated?: boolean } | null = null;

      if (isPaystack) {
        const paymentReference = `PSK_${createdBooking.bookingRef}_${Date.now()}`;
        await prisma.payment.create({
          data: {
            branchId: branch.id,
            bookingId: createdBooking.id,
            amount: totalAmount,
            method: 'PAYSTACK',
            reference: paymentReference,
            status: 'PENDING',
          },
        });

        const init = await initializePaystackPayment({
          email: createdBooking.guestEmail,
          amountNaira: totalAmount,
          reference: paymentReference,
          callbackUrl: `${env.FRONTEND_URL}/payment/callback`,
          metadata: {
            bookingId: createdBooking.id,
            bookingRef: createdBooking.bookingRef,
            branchId: branch.id,
          },
        });
        paystack = {
          authorizationUrl: init.authorizationUrl,
          reference: init.reference,
          simulated: init.simulated,
        };
      } else {
        // PAY_AT_HOTEL confirms immediately and dispatches Email + SMS + WhatsApp receipts
        notificationService
          .sendBookingConfirmation({
            bookingRef: createdBooking.bookingRef,
            branchName: branch.name,
            branchAddress: branch.address,
            branchPhone: branch.phone,
            categoryName: category.name,
            guestName: createdBooking.guestName,
            guestEmail: createdBooking.guestEmail,
            guestPhone: createdBooking.guestPhone,
            whatsappNumber: createdBooking.whatsappNumber,
            checkInDate,
            checkOutDate,
            nights,
            totalAmount,
            paymentMethod: 'PAY_AT_HOTEL',
            paymentStatus: 'PENDING (Pay at Hotel)',
          })
          .catch((err) => console.warn('[Notifications] Non-blocking dispatch error:', err));
      }

      res.status(201).json(
        successResponse({
          booking: {
            ...createdBooking,
            totalAmount: Number(createdBooking.totalAmount),
          },
          paystack,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/bookings/my
 * Authenticated customer booking history.
 */
bookingsRouter.get(
  '/my',
  authenticateJwt,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bookings = await prisma.booking.findMany({
        where: {
          OR: [
            { customerId: req.authUser!.id },
            { guestEmail: req.authUser!.email.toLowerCase() },
          ],
        },
        include: {
          branch: { select: { id: true, name: true, slug: true, state: true, address: true, phone: true } },
          category: { select: { id: true, name: true, slug: true, images: true } },
          assignedRoom: { select: { roomNumber: true, floor: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json(
        successResponse(
          bookings.map((b) => ({
            ...b,
            totalAmount: Number(b.totalAmount),
          }))
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function matchesGuestContact(bookingEmail: string, bookingPhone: string, rawContact: string): boolean {
  const contact = rawContact.trim().toLowerCase();
  if (!contact) return false;
  if (bookingEmail.toLowerCase() === contact) return true;

  const cleanPhone = bookingPhone.replace(/\s+/g, '').toLowerCase();
  const cleanInputPhone = contact.replace(/\s+/g, '');
  if (cleanPhone === cleanInputPhone) return true;

  const phoneDigits = normalizeDigits(bookingPhone);
  const inputDigits = normalizeDigits(rawContact);
  if (inputDigits.length >= 7 && phoneDigits.length >= 7) {
    if (phoneDigits === inputDigits) return true;
    // Handle Nigerian local (080...) vs international (+23480...) formats
    const tailLen = Math.min(10, phoneDigits.length, inputDigits.length);
    if (tailLen >= 7 && phoneDigits.slice(-tailLen) === inputDigits.slice(-tailLen)) {
      return true;
    }
  }
  return false;
}

const PUBLIC_LOOKUP_INCLUDE = {
  branch: {
    select: {
      id: true,
      name: true,
      slug: true,
      state: true,
      address: true,
      phone: true,
      policies: true,
    },
  },
  category: { select: { id: true, name: true, slug: true, basePricePerNight: true } },
  assignedRoom: { select: { roomNumber: true, floor: true } },
} as const;

async function findBookingsByContact(rawContact: string, rawRef?: string) {
  const contact = rawContact.trim().toLowerCase();
  const ref = rawRef?.trim().toUpperCase() || '';

  if (ref) {
    const booking = await prisma.booking.findUnique({
      where: { bookingRef: ref },
      include: PUBLIC_LOOKUP_INCLUDE,
    });
    if (!booking) {
      throw new NotFoundError(`Reservation "${ref}" was not found.`);
    }
    if (!matchesGuestContact(booking.guestEmail, booking.guestPhone, contact)) {
      throw new NotFoundError('Reservation reference and email/phone combination do not match.');
    }
    return [booking];
  }

  const isEmail = contact.includes('@');
  if (isEmail) {
    const matches = await prisma.booking.findMany({
      where: {
        guestEmail: { equals: contact, mode: 'insensitive' },
      },
      include: PUBLIC_LOOKUP_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    return matches;
  }

  const inputDigits = normalizeDigits(rawContact);
  if (inputDigits.length < 7) {
    throw new BadRequestError(
      'Please enter a valid email address or phone number (at least 7 digits).'
    );
  }
  const suffix = inputDigits.slice(-7);
  const candidates = await prisma.booking.findMany({
    where: {
      OR: [
        { guestPhone: { contains: suffix } },
        { guestPhone: { contains: inputDigits.slice(-4) } },
      ],
    },
    include: PUBLIC_LOOKUP_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return candidates
    .filter((b) => matchesGuestContact(b.guestEmail, b.guestPhone, rawContact))
    .slice(0, 25);
}

/**
 * GET /api/bookings/lookup-list?contact=...&ref=...
 * Public self-service reservation lookup by email or phone only (booking code optional).
 * Returns all matching reservations ordered newest-first.
 */
bookingsRouter.get(
  '/lookup-list',
  bookingRateLimiter,
  validateRequest({ query: lookupQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ref = typeof req.query.ref === 'string' ? req.query.ref : undefined;
      const contact = String(req.query.contact);
      const matches = await findBookingsByContact(contact, ref);

      if (matches.length === 0) {
        throw new NotFoundError(
          'No booking was found for that email address or phone number.'
        );
      }

      res.json(
        successResponse(
          matches.map((b) => ({
            ...b,
            totalAmount: Number(b.totalAmount),
          }))
        )
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/bookings/lookup?ref=...&contact=...
 * Public self-service reservation lookup using email/phone (booking_ref optional).
 */
bookingsRouter.get(
  '/lookup',
  bookingRateLimiter,
  validateRequest({ query: lookupQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ref = typeof req.query.ref === 'string' ? req.query.ref : undefined;
      const contact = String(req.query.contact);
      const matches = await findBookingsByContact(contact, ref);

      if (matches.length === 0) {
        throw new NotFoundError(
          'No booking was found for that email address or phone number.'
        );
      }

      const booking = matches[0];
      res.json(
        successResponse({
          ...booking,
          totalAmount: Number(booking.totalAmount),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/bookings/:ref/cancel
 * Enforces branch free-cancellation window and immediately releases category inventory.
 */
bookingsRouter.post(
  '/:ref/cancel',
  validateRequest({ body: cancelBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ref = req.params.ref.trim().toUpperCase();
      const contact = String(req.body.contact).trim().toLowerCase();

      const booking = await prisma.booking.findUnique({
        where: { bookingRef: ref },
        include: { branch: true },
      });

      if (!booking) {
        throw new NotFoundError(`Reservation "${ref}" was not found.`);
      }

      const cleanPhone = booking.guestPhone.replace(/\s+/g, '').toLowerCase();
      const cleanInputPhone = contact.replace(/\s+/g, '');
      if (
        booking.guestEmail.toLowerCase() !== contact &&
        cleanPhone !== cleanInputPhone &&
        !cleanPhone.endsWith(cleanInputPhone)
      ) {
        throw new NotFoundError('Guest contact does not match this reservation.');
      }

      if (booking.bookingStatus === 'CHECKED_IN' || booking.bookingStatus === 'CHECKED_OUT') {
        throw new BadRequestError('Checked-in or completed stays cannot be cancelled online.');
      }
      if (booking.bookingStatus === 'CANCELLED') {
        throw new BadRequestError('This reservation has already been cancelled.');
      }

      const policies = (booking.branch.policies as Record<string, unknown>) || {};
      const freeWindowHours =
        typeof policies.freeCancellationHours === 'number' ? policies.freeCancellationHours : 24;
      const hoursUntilCheckIn =
        (booking.checkInDate.getTime() - Date.now()) / (1000 * 60 * 60);

      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: {
          bookingStatus: 'CANCELLED',
          holdExpiresAt: null,
        },
      });

      res.json(
        successResponse({
          bookingRef: updated.bookingRef,
          bookingStatus: updated.bookingStatus,
          withinFreeCancellationWindow: hoursUntilCheckIn >= freeWindowHours,
          message:
            hoursUntilCheckIn >= freeWindowHours
              ? 'Reservation cancelled within the free cancellation window. Inventory has been released.'
              : 'Reservation cancelled. Note: cancellation occurred inside the branch late-cancellation window.',
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/bookings/:ref
 * Self-service guest booking modification (guest info + check-in/out dates).
 * Verifies guest contact, locks category inventory via advisory lock if dates change,
 * recalculates nights & total amount, and prevents double-booking.
 */
bookingsRouter.patch(
  '/:ref',
  validateRequest({ body: modifyBookingBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ref = req.params.ref.trim().toUpperCase();
      const {
        contact,
        guestName,
        guestEmail,
        guestPhone,
        whatsappNumber,
        checkInDate,
        checkOutDate,
      } = req.body as {
        contact: string;
        guestName?: string;
        guestEmail?: string;
        guestPhone?: string;
        whatsappNumber?: string | null;
        checkInDate?: string;
        checkOutDate?: string;
      };

      const existing = await prisma.booking.findUnique({
        where: { bookingRef: ref },
        include: { branch: true, category: true },
      });

      if (!existing) {
        throw new NotFoundError(`Reservation "${ref}" was not found.`);
      }

      const cleanContact = contact.trim().toLowerCase();
      const cleanPhone = existing.guestPhone.replace(/\s+/g, '').toLowerCase();
      const cleanInputPhone = cleanContact.replace(/\s+/g, '');
      const matchesContact =
        existing.guestEmail.toLowerCase() === cleanContact ||
        cleanPhone === cleanInputPhone ||
        cleanPhone.endsWith(cleanInputPhone);

      if (!matchesContact) {
        throw new NotFoundError('Guest contact does not match this reservation.');
      }

      if (existing.bookingStatus !== 'CONFIRMED' && existing.bookingStatus !== 'PENDING_PAYMENT') {
        throw new BadRequestError(
          `Bookings with status "${existing.bookingStatus}" can no longer be edited online.`
        );
      }

      const currentInStr = existing.checkInDate.toISOString().slice(0, 10);
      const currentOutStr = existing.checkOutDate.toISOString().slice(0, 10);
      const nextInStr = checkInDate || currentInStr;
      const nextOutStr = checkOutDate || currentOutStr;

      if (new Date(nextOutStr) <= new Date(nextInStr)) {
        throw new BadRequestError('Check-out date must be strictly after check-in date.');
      }

      const datesChanged = nextInStr !== currentInStr || nextOutStr !== currentOutStr;
      const nextNights = enumerateStayNights(nextInStr, nextOutStr).length;
      const nextTotalAmount = Number(existing.category.basePricePerNight) * nextNights;
      const previousTotal = Number(existing.totalAmount);

      const updated = await prisma.$transaction(async (tx) => {
        if (datesChanged) {
          await acquireCategoryAdvisoryLock(tx, existing.branchId, existing.categoryId);

          const avail = await calculateCategoryAvailability(tx, {
            branchId: existing.branchId,
            categoryId: existing.categoryId,
            checkIn: nextInStr,
            checkOut: nextOutStr,
            excludeBookingId: existing.id,
          });

          if (!avail.isAvailable || avail.availableCount <= 0) {
            throw new ConflictError(
              `${existing.category.name} is sold out on one or more of your new dates. Please select alternative dates.`,
              'CATEGORY_SOLD_OUT'
            );
          }
        }

        const nextPaymentStatus =
          existing.paymentStatus === 'PAID' && nextTotalAmount > previousTotal
            ? 'PARTIAL'
            : existing.paymentStatus;

        return tx.booking.update({
          where: { id: existing.id },
          data: {
            ...(guestName !== undefined ? { guestName: guestName.trim() } : {}),
            ...(guestEmail !== undefined ? { guestEmail: guestEmail.trim().toLowerCase() } : {}),
            ...(guestPhone !== undefined ? { guestPhone: guestPhone.trim() } : {}),
            ...(whatsappNumber !== undefined
              ? { whatsappNumber: whatsappNumber ? whatsappNumber.trim() : null }
              : {}),
            ...(datesChanged
              ? {
                  checkInDate: new Date(`${nextInStr}T00:00:00.000Z`),
                  checkOutDate: new Date(`${nextOutStr}T00:00:00.000Z`),
                  nights: nextNights,
                  totalAmount: nextTotalAmount,
                  paymentStatus: nextPaymentStatus,
                }
              : {}),
          },
          include: {
            branch: {
              select: {
                id: true,
                name: true,
                slug: true,
                state: true,
                address: true,
                phone: true,
                policies: true,
              },
            },
            category: { select: { id: true, name: true, slug: true, basePricePerNight: true } },
            assignedRoom: { select: { roomNumber: true, floor: true } },
          },
        });
      });

      res.json(
        successResponse({
          ...updated,
          totalAmount: Number(updated.totalAmount),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
