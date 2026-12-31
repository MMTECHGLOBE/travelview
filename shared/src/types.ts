// =============================================================================
// SHARED DOMAIN TYPES - TRAVEL VIEW HOTEL MULTI-BRANCH HOSPITALITY PLATFORM
// =============================================================================

export const DEPARTMENT_KEYS = [
  'admin',
  'front_desk',
  'procurement',
  'kitchen',
  'food_and_beverage',
  'housekeeping',
  'maintenance',
  'accounts',
  'utilities',
] as const;

export type DepartmentKey = (typeof DEPARTMENT_KEYS)[number];

export const STAFF_ROLES = [
  'super_admin',
  'corporate_viewer',
  'branch_manager',
  'front_desk',
  'housekeeping',
  'accounts',
  'kitchen',
  'kitchen_manager',
  'waiter',
  'procurement',
  'store_manager',
  'food_and_beverage',
  'maintenance_supervisor',
  'maintenance_technician',
  'maintenance',
  'utilities_manager',
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const CORPORATE_ROLES: readonly StaffRole[] = ['super_admin', 'corporate_viewer'] as const;

export const BRANCH_ROLES: readonly StaffRole[] = [
  'branch_manager',
  'front_desk',
  'housekeeping',
  'accounts',
  'kitchen',
  'kitchen_manager',
  'waiter',
  'procurement',
  'store_manager',
  'food_and_beverage',
  'maintenance_supervisor',
  'maintenance_technician',
  'maintenance',
  'utilities_manager',
] as const;

export const ROOM_STATUSES = ['AVAILABLE', 'OCCUPIED', 'DIRTY', 'MAINTENANCE'] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const BOOKING_PAYMENT_METHODS = ['PAYSTACK', 'PAY_AT_HOTEL'] as const;
export type BookingPaymentMethod = (typeof BOOKING_PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'PARTIAL', 'REFUNDED', 'FAILED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'CANCELLED',
  'EXPIRED',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const TRANSACTION_PAYMENT_METHODS = ['PAYSTACK', 'POS', 'BANK_TRANSFER', 'CASH'] as const;
export type TransactionPaymentMethod = (typeof TRANSACTION_PAYMENT_METHODS)[number];

export const TRANSACTION_STATUSES = ['SUCCESS', 'PENDING', 'FAILED'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const HOUSEKEEPING_STATUSES = ['DIRTY_ALERT', 'IN_PROGRESS', 'CLEANED'] as const;
export type HousekeepingStatus = (typeof HOUSEKEEPING_STATUSES)[number];

// -----------------------------------------------------------------------------
// ENTITY INTERFACES
// -----------------------------------------------------------------------------

export interface BranchPolicies {
  checkInTime?: string;
  checkOutTime?: string;
  allowPayAtHotel?: boolean;
  freeCancellationHours?: number;
  cancellationPolicy?: string;
  childPolicy?: string;
  petPolicy?: string;
  smokingPolicy?: string;
}

export interface Branch {
  id: string;
  name: string;
  slug: string;
  state: string;
  address: string;
  phone: string;
  email: string;
  description: string | null;
  heroImage: string | null;
  galleryImages: string[];
  policies: BranchPolicies;
  isActive: boolean;
  createdAt: string;
  departments?: BranchDepartment[];
  roomCategories?: RoomCategorySummary[];
}

export interface BranchDepartment {
  id: string;
  branchId: string;
  name: string;
  departmentKey: DepartmentKey;
  isActive: boolean;
}

export interface StaffProfile {
  id: string;
  branchId: string | null;
  departmentId: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl?: string | null;
  jobTitle?: string | null;
  bio?: string | null;
  role: StaffRole;
  isActive: boolean;
  invitedBy: string | null;
  createdAt: string;
  branch?: Pick<Branch, 'id' | 'name' | 'slug' | 'state'> | null;
  department?: Pick<BranchDepartment, 'id' | 'name' | 'departmentKey'> | null;
}

export interface RoomCategorySummary {
  id: string;
  branchId: string;
  name: string;
  slug: string;
  description: string | null;
  basePricePerNight: number;
  maxGuests: number;
  amenities: string[];
  images: string[];
  isActive: boolean;
  totalRooms?: number;
  availableRooms?: number;
}

export interface Room {
  id: string;
  branchId: string;
  categoryId: string;
  roomNumber: string;
  floor: string;
  status: RoomStatus;
  maintenanceReason: string | null;
  updatedAt: string;
}

export interface Booking {
  id: string;
  bookingRef: string;
  branchId: string;
  categoryId: string;
  assignedRoomId: string | null;
  customerId: string | null;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  whatsappNumber: string | null;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  totalAmount: number;
  paymentMethod: BookingPaymentMethod;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  holdExpiresAt: string | null;
  checkedInBy: string | null;
  checkedOutBy: string | null;
  createdAt: string;
}

export interface Payment {
  id: string;
  branchId: string;
  bookingId: string;
  amount: number;
  method: TransactionPaymentMethod;
  reference: string;
  status: TransactionStatus;
  verifiedAt: string | null;
  recordedBy: string | null;
}

export interface HousekeepingLog {
  id: string;
  branchId: string;
  roomId: string;
  bookingId: string | null;
  status: HousekeepingStatus;
  triggeredAt: string;
  cleanedBy: string | null;
  cleanedAt: string | null;
}

// -----------------------------------------------------------------------------
// API RESPONSE & AUTH ENVELOPES
// -----------------------------------------------------------------------------

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface AuthenticatedUserSummary {
  id: string;
  email: string;
  fullName: string | null;
}

export interface MeResponse {
  user: AuthenticatedUserSummary;
  staffProfile: StaffProfile | null;
  permissions: Permission[];
  defaultDashboard: string;
}

export type Permission =
  | 'corporate:read'
  | 'corporate:branches:write'
  | 'corporate:staff:invite'
  | 'corporate:impersonate'
  | 'branch:read'
  | 'branch:categories:write'
  | 'branch:rooms:write'
  | 'branch:rooms:maintenance'
  | 'branch:staff:invite'
  | 'branch:staff:status'
  | 'frontdesk:bookings:read'
  | 'frontdesk:checkin'
  | 'frontdesk:checkout'
  | 'frontdesk:walkin'
  | 'housekeeping:read'
  | 'housekeeping:clean'
  | 'accounts:read'
  | 'accounts:export'
  | 'kitchen:read'
  | 'kitchen:orders:create'
  | 'kitchen:orders:process'
  | 'kitchen:orders:serve'
  | 'kitchen:recipes:write'
  | 'kitchen:wastage:write'
  | 'store:read'
  | 'store:write'
  | 'store:adjust:approve'
  | 'maintenance:read'
  | 'maintenance:create'
  | 'maintenance:assign'
  | 'maintenance:work'
  | 'maintenance:verify'
  | 'diesel:read'
  | 'diesel:write'
  | 'electricity:read'
  | 'electricity:write'
  | 'reports:ops:read'
  | 'audit:read'
  | 'procurement:read'
  | 'fnb:read';
