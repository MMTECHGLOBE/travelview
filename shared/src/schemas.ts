import { z } from 'zod';
import {
  BOOKING_PAYMENT_METHODS,
  DEPARTMENT_KEYS,
  HOUSEKEEPING_STATUSES,
  ROOM_STATUSES,
  STAFF_ROLES,
  TRANSACTION_PAYMENT_METHODS,
} from './types';

// =============================================================================
// ZOD VALIDATION SCHEMAS (SHARED ACROSS BACKEND & FRONTEND)
// =============================================================================

export const uuidSchema = z.string().uuid('Invalid UUID identifier');

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const branchPoliciesSchema = z.object({
  checkInTime: z.string().default('14:00'),
  checkOutTime: z.string().default('12:00'),
  allowPayAtHotel: z.boolean().default(true),
  freeCancellationHours: z.number().int().min(0).default(24),
  cancellationPolicy: z.string().optional(),
  childPolicy: z.string().optional(),
  petPolicy: z.string().optional(),
  smokingPolicy: z.string().optional(),
});

export const departmentInputSchema = z.object({
  name: z.string().min(2).max(100),
  departmentKey: z.enum(DEPARTMENT_KEYS),
  isActive: z.boolean().default(true),
});

export const createBranchSchema = z.object({
  name: z.string().min(2).max(150),
  slug: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, and hyphens only'),
  state: z.string().min(2).max(100),
  address: z.string().min(5).max(500),
  phone: z.string().min(7).max(40),
  email: z.string().email().max(150),
  description: z.string().max(2000).optional(),
  heroImage: z.string().optional().nullable(),
  galleryImages: z.array(z.string()).default([]),
  policies: branchPoliciesSchema.default({}),
  isActive: z.boolean().default(true),
  departments: z.array(departmentInputSchema).optional(),
});

export const updateBranchSchema = createBranchSchema.partial().omit({ slug: true });

export const inviteStaffSchema = z.object({
  email: z.string().email('Valid email address is required').transform((v) => v.trim().toLowerCase()),
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(120),
  phone: z.string().min(7).max(30).optional().nullable(),
  role: z.enum(STAFF_ROLES),
  branchId: uuidSchema.nullable().optional(),
  departmentId: uuidSchema.nullable().optional(),
});

export const updateStaffStatusSchema = z.object({
  isActive: z.boolean(),
});

export const updateStaffRoleSchema = z.object({
  role: z.enum(STAFF_ROLES),
  branchId: uuidSchema.nullable().optional(),
});

export const createRoomCategorySchema = z.object({
  branchId: uuidSchema.optional(),
  name: z.string().min(2).max(120),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers, and hyphens only'),
  description: z.string().max(2000).optional().nullable(),
  basePricePerNight: z.coerce.number().positive('Nightly rate must be positive'),
  maxGuests: z.coerce.number().int().min(1).max(20).default(2),
  amenities: z.array(z.string()).default([]),
  images: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

export const updateRoomCategorySchema = createRoomCategorySchema.partial();

export const createRoomSchema = z.object({
  branchId: uuidSchema.optional(),
  categoryId: uuidSchema,
  roomNumber: z.string().min(1).max(20),
  floor: z.string().min(1).max(30).default('Ground Floor'),
  status: z.enum(ROOM_STATUSES).default('AVAILABLE'),
  maintenanceReason: z.string().max(500).optional().nullable(),
});

export const toggleRoomMaintenanceSchema = z.object({
  maintenance: z.boolean(),
  maintenanceReason: z.string().max(500).optional().nullable(),
});

export const availabilityQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    branchSlug: z.string().min(2).optional(),
    categoryId: uuidSchema.optional(),
    checkIn: dateStringSchema,
    checkOut: dateStringSchema,
    guests: z.coerce.number().int().min(1).max(20).default(1),
  })
  .refine((data) => new Date(data.checkOut) > new Date(data.checkIn), {
    message: 'Check-out date must be after check-in date',
    path: ['checkOut'],
  });

export const createBookingSchema = z
  .object({
    branchId: uuidSchema,
    categoryId: uuidSchema,
    guestName: z.string().min(2).max(120),
    guestEmail: z.string().email().max(150),
    guestPhone: z.string().min(7).max(30),
    whatsappNumber: z.string().min(7).max(30).optional().nullable(),
    checkInDate: dateStringSchema,
    checkOutDate: dateStringSchema,
    paymentMethod: z.enum(BOOKING_PAYMENT_METHODS),
  })
  .refine((data) => new Date(data.checkOutDate) > new Date(data.checkInDate), {
    message: 'Check-out date must be strictly after check-in date',
    path: ['checkOutDate'],
  });

export const frontDeskCheckInSchema = z.object({
  assignedRoomId: uuidSchema,
});

export const walkInBookingSchema = z
  .object({
    categoryId: uuidSchema,
    assignedRoomId: uuidSchema,
    guestName: z.string().min(2).max(120),
    guestEmail: z.string().email().max(150).optional().or(z.literal('')),
    guestPhone: z.string().min(7).max(30),
    whatsappNumber: z.string().min(7).max(30).optional().nullable(),
    checkInDate: dateStringSchema,
    checkOutDate: dateStringSchema,
    paymentMethod: z.enum(TRANSACTION_PAYMENT_METHODS),
    paymentReference: z.string().max(120).optional(),
    amountPaid: z.coerce.number().nonnegative(),
  })
  .refine((data) => new Date(data.checkOutDate) > new Date(data.checkInDate), {
    message: 'Check-out date must be strictly after check-in date',
    path: ['checkOutDate'],
  });

export const updateHousekeepingLogSchema = z.object({
  status: z.enum(HOUSEKEEPING_STATUSES),
});

export const updateOwnProfileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(120).optional(),
  phone: z.string().max(40).nullable().optional(),
  jobTitle: z.string().max(100).nullable().optional(),
  bio: z.string().max(500).nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type InviteStaffInput = z.infer<typeof inviteStaffSchema>;
export type UpdateStaffStatusInput = z.infer<typeof updateStaffStatusSchema>;
export type CreateRoomCategoryInput = z.infer<typeof createRoomCategorySchema>;
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type AvailabilityQueryInput = z.infer<typeof availabilityQuerySchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type WalkInBookingInput = z.infer<typeof walkInBookingSchema>;
export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
