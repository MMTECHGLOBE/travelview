import {
  ApiResponse,
  Branch,
  ChangePasswordInput,
  CreateBranchInput,
  CreateBookingInput,
  CreateRoomCategoryInput,
  CreateRoomInput,
  InviteStaffInput,
  MeResponse,
  SiteSettingsConfig,
  StaffProfile,
  StaffRole,
  UpdateBranchInput,
  UpdateOwnProfileInput,
  UpdateSiteSettingsInput,
  UploadBrandAssetInput,
  WalkInBookingInput,
} from '@travelview/shared';
import { getAuthToken } from './auth-token';

const PRODUCTION_FALLBACK_API = 'https://w5g2wty6t5mku3pjdnpu3dzf.37.27.152.61.sslip.io';

function resolveApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:10000';
    }
    return PRODUCTION_FALLBACK_API;
  }
  return process.env.NODE_ENV === 'production'
    ? PRODUCTION_FALLBACK_API
    : 'http://localhost:10000';
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getAccessToken(explicitToken?: string): Promise<string | null> {
  if (explicitToken) return explicitToken;
  return getAuthToken();
}

async function fetchWithColdStartRetry(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (firstErr) {
    // Retry once after a brief pause in case the backend server is waking from cold start
    await new Promise((resolve) => setTimeout(resolve, 2000));
    try {
      return await fetch(url, init);
    } catch {
      throw new ApiClientError(
        'Could not connect right now. Please check your internet connection and try again.',
        0,
        'NETWORK_UNREACHABLE'
      );
    }
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    token?: string;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, token, requireAuth = false } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const accessToken = await getAccessToken(token);
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (requireAuth) {
    throw new ApiClientError('Please sign in to continue.', 401, 'UNAUTHORIZED');
  }

  const response = await fetchWithColdStartRetry(`${resolveApiBase()}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;

  if (!response.ok || !payload || !payload.success) {
    const errPayload = payload && !payload.success ? payload.error : null;
    throw new ApiClientError(
      errPayload?.message || 'Something went wrong. Please try again.',
      response.status,
      errPayload?.code || 'REQUEST_FAILED',
      errPayload?.details
    );
  }

  return payload.data;
}

// -----------------------------------------------------------------------------
// AUTH & STAFF RBAC
// -----------------------------------------------------------------------------

export function authLogin(
  email: string,
  password: string
): Promise<{ token: string; me: MeResponse }> {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export function authRegister(
  fullName: string,
  email: string,
  password: string
): Promise<{ token: string; me: MeResponse }> {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: { fullName, email, password },
  });
}

export interface InvitePreviewResponse {
  email: string;
  fullName: string;
  role: StaffRole | null;
  roleLabel: string | null;
  branchName: string | null;
}

export function fetchInviteDetails(token: string): Promise<InvitePreviewResponse> {
  return apiRequest<InvitePreviewResponse>(`/api/auth/invite/${encodeURIComponent(token)}`);
}

export function acceptStaffInvite(
  token: string,
  password: string
): Promise<{ token: string; me: MeResponse }> {
  return apiRequest('/api/auth/accept-invite', {
    method: 'POST',
    body: { token, password },
  });
}

export function requestPasswordReset(email: string): Promise<{ message: string }> {
  return apiRequest('/api/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
}

export function confirmPasswordReset(
  token: string,
  password: string
): Promise<{ token: string; me: MeResponse }> {
  return apiRequest('/api/auth/reset-password', {
    method: 'POST',
    body: { token, password },
  });
}

export function fetchMe(token?: string): Promise<MeResponse> {
  return apiRequest<MeResponse>('/api/me', { token, requireAuth: true });
}

export function updateOwnProfile(input: UpdateOwnProfileInput): Promise<MeResponse> {
  return apiRequest<MeResponse>('/api/me/profile', {
    method: 'PATCH',
    body: input,
    requireAuth: true,
  });
}

export function changeOwnPassword(input: ChangePasswordInput): Promise<{ updated: boolean }> {
  return apiRequest<{ updated: boolean }>('/api/me/change-password', {
    method: 'POST',
    body: input,
    requireAuth: true,
  });
}

export function fetchStaffList(branchId?: string): Promise<StaffProfile[]> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
  return apiRequest<StaffProfile[]>(`/api/staff${qs}`, { requireAuth: true });
}

export function inviteStaff(
  input: InviteStaffInput
): Promise<{ staffProfile: StaffProfile; invitationSent: boolean; inviteUrl?: string }> {
  return apiRequest('/api/staff/invite', { method: 'POST', body: input, requireAuth: true });
}

export function updateStaffStatus(staffId: string, isActive: boolean): Promise<StaffProfile> {
  return apiRequest(`/api/staff/${encodeURIComponent(staffId)}/status`, {
    method: 'PATCH',
    body: { isActive },
    requireAuth: true,
  });
}

export function updateStaffRole(
  staffId: string,
  payload: { role: StaffRole; branchId?: string | null }
): Promise<StaffProfile> {
  return apiRequest(`/api/staff/${encodeURIComponent(staffId)}/role`, {
    method: 'PATCH',
    body: payload,
    requireAuth: true,
  });
}

// -----------------------------------------------------------------------------
// PUBLIC BRANCHES, AVAILABILITY & BOOKINGS
// -----------------------------------------------------------------------------

export function fetchPublicBranches(): Promise<Branch[]> {
  return apiRequest<Branch[]>('/api/branches');
}

export function fetchBranchBySlug(slug: string): Promise<Branch> {
  return apiRequest<Branch>(`/api/branches/${encodeURIComponent(slug)}`);
}

export function createBranch(input: CreateBranchInput): Promise<Branch> {
  return apiRequest<Branch>('/api/branches', { method: 'POST', body: input, requireAuth: true });
}

export function updateBranch(branchId: string, input: UpdateBranchInput): Promise<Branch> {
  return apiRequest<Branch>(`/api/branches/${encodeURIComponent(branchId)}`, {
    method: 'PATCH',
    body: input,
    requireAuth: true,
  });
}

export function deleteBranch(
  branchId: string
): Promise<{ id: string; name: string; deleted: boolean }> {
  return apiRequest<{ id: string; name: string; deleted: boolean }>(
    `/api/branches/${encodeURIComponent(branchId)}`,
    {
      method: 'DELETE',
      requireAuth: true,
    }
  );
}

// -----------------------------------------------------------------------------
// WEBSITE & BRAND CMS SETTINGS (SUPER ADMIN)
// -----------------------------------------------------------------------------

export function fetchSiteSettings(): Promise<SiteSettingsConfig> {
  return apiRequest<SiteSettingsConfig>('/api/settings');
}

export function updateSiteSettings(input: UpdateSiteSettingsInput): Promise<SiteSettingsConfig> {
  return apiRequest<SiteSettingsConfig>('/api/settings', {
    method: 'PUT',
    body: input,
    requireAuth: true,
  });
}

export function uploadBrandAsset(
  input: UploadBrandAssetInput
): Promise<{ url: string; storage: 'supabase' | 'inline' }> {
  return apiRequest<{ url: string; storage: 'supabase' | 'inline' }>(
    '/api/settings/upload-asset',
    {
      method: 'POST',
      body: input,
      requireAuth: true,
    }
  );
}

export interface AvailableCategoryItem {
  id: string;
  branchId: string;
  name: string;
  slug: string;
  description: string | null;
  basePricePerNight: number;
  maxGuests: number;
  amenities: string[];
  images: string[];
  totalOperationalRooms: number;
  availableCount: number;
  isAvailable: boolean;
}

export interface AvailabilityResponse {
  branchId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  categories: AvailableCategoryItem[];
}

export function fetchAvailability(params: {
  branchSlug?: string;
  branchId?: string;
  categoryId?: string;
  checkIn: string;
  checkOut: string;
  guests?: number;
}): Promise<AvailabilityResponse> {
  const qs = new URLSearchParams({
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    guests: String(params.guests ?? 1),
  });
  if (params.branchSlug) qs.set('branchSlug', params.branchSlug);
  if (params.branchId) qs.set('branchId', params.branchId);
  if (params.categoryId) qs.set('categoryId', params.categoryId);
  return apiRequest<AvailabilityResponse>(`/api/availability?${qs.toString()}`);
}

export interface AvailabilityCalendarResponse {
  branchId: string;
  categoryId: string;
  totalOperationalRooms: number;
  soldOutDates: string[];
  days: Array<{ date: string; totalOperational: number; booked: number; available: number }>;
}

export function fetchAvailabilityCalendar(
  branchId: string,
  categoryId: string,
  days = 45
): Promise<AvailabilityCalendarResponse> {
  const qs = new URLSearchParams({ branchId, categoryId, days: String(days) });
  return apiRequest<AvailabilityCalendarResponse>(`/api/availability/calendar?${qs.toString()}`);
}

export interface BookingRecord {
  id: string;
  bookingRef: string;
  branchId: string;
  categoryId: string;
  assignedRoomId: string | null;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  whatsappNumber: string | null;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  totalAmount: number;
  paymentMethod: 'PAYSTACK' | 'PAY_AT_HOTEL';
  paymentStatus: string;
  bookingStatus: string;
  holdExpiresAt: string | null;
  createdAt: string;
  branch?: { id: string; name: string; slug: string; state: string; address: string; phone: string };
  category?: { id: string; name: string; slug: string; basePricePerNight?: number };
  assignedRoom?: { id?: string; roomNumber: string; floor: string } | null;
}

export function createCustomerBooking(input: CreateBookingInput): Promise<{
  booking: BookingRecord;
  paystack: { authorizationUrl: string; reference: string; simulated?: boolean } | null;
}> {
  return apiRequest('/api/bookings', { method: 'POST', body: input });
}

export function lookupBooking(ref: string, contact: string): Promise<BookingRecord> {
  const qs = new URLSearchParams({ contact, ...(ref ? { ref } : {}) });
  return apiRequest<BookingRecord>(`/api/bookings/lookup?${qs.toString()}`);
}

export function lookupBookingsByContact(
  contact: string,
  ref?: string
): Promise<BookingRecord[]> {
  const qs = new URLSearchParams({ contact, ...(ref ? { ref } : {}) });
  return apiRequest<BookingRecord[]>(`/api/bookings/lookup-list?${qs.toString()}`);
}

export function cancelBooking(
  ref: string,
  contact: string
): Promise<{ bookingRef: string; bookingStatus: string; message: string }> {
  return apiRequest(`/api/bookings/${encodeURIComponent(ref)}/cancel`, {
    method: 'POST',
    body: { contact },
  });
}

export function modifyBooking(
  ref: string,
  payload: {
    contact: string;
    guestName?: string;
    guestEmail?: string;
    guestPhone?: string;
    whatsappNumber?: string | null;
    checkInDate?: string;
    checkOutDate?: string;
  }
): Promise<BookingRecord> {
  return apiRequest<BookingRecord>(`/api/bookings/${encodeURIComponent(ref)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function fetchMyBookings(): Promise<BookingRecord[]> {
  return apiRequest<BookingRecord[]>('/api/bookings/my', { requireAuth: true });
}

export function verifyPaystackReference(reference: string): Promise<{
  bookingRef: string;
  bookingStatus: string;
  paymentStatus: string;
  reference: string;
}> {
  return apiRequest(`/api/payments/paystack/verify/${encodeURIComponent(reference)}`);
}

// -----------------------------------------------------------------------------
// PHASE 5 OPERATIONAL ENDPOINTS
// -----------------------------------------------------------------------------

export interface CorporateOverviewResponse {
  summary: {
    totalBranches: number;
    totalRevenue: number;
    totalRooms: number;
    totalOccupied: number;
    avgOccupancy: number;
  };
  branches: Array<{
    id: string;
    name: string;
    slug: string;
    state: string;
    isActive: boolean;
    departmentsCount: number;
    totalRooms: number;
    availableRooms: number;
    occupiedRooms: number;
    dirtyRooms: number;
    maintenanceRooms: number;
    occupancyRate: number;
    revenue: number;
    activeBookings: number;
  }>;
}

export function fetchCorporateOverview(params?: {
  startDate?: string;
  endDate?: string;
}): Promise<CorporateOverviewResponse> {
  const qs = new URLSearchParams();
  if (params?.startDate) qs.set('startDate', params.startDate);
  if (params?.endDate) qs.set('endDate', params.endDate);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<CorporateOverviewResponse>(`/api/ops/corporate/overview${query}`, {
    requireAuth: true,
  });
}

export interface OpsCategoryWithRooms {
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
  rooms: Array<{
    id: string;
    roomNumber: string;
    floor: string;
    status: 'AVAILABLE' | 'OCCUPIED' | 'DIRTY' | 'MAINTENANCE';
    maintenanceReason: string | null;
  }>;
}

export function fetchOpsCategories(branchId?: string): Promise<OpsCategoryWithRooms[]> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
  return apiRequest<OpsCategoryWithRooms[]>(`/api/ops/categories${qs}`, { requireAuth: true });
}

export function createOpsCategory(input: CreateRoomCategoryInput): Promise<OpsCategoryWithRooms> {
  return apiRequest('/api/ops/categories', { method: 'POST', body: input, requireAuth: true });
}

export function updateOpsCategory(
  id: string,
  input: Partial<CreateRoomCategoryInput> & { branchId?: string }
): Promise<OpsCategoryWithRooms> {
  return apiRequest(`/api/ops/categories/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
    requireAuth: true,
  });
}

export function deleteOpsCategory(
  id: string
): Promise<{ deleted: boolean; id: string; name: string }> {
  return apiRequest(`/api/ops/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}

export function createOpsRoom(input: CreateRoomInput): Promise<unknown> {
  return apiRequest('/api/ops/rooms', { method: 'POST', body: input, requireAuth: true });
}

export function deleteOpsRoom(
  id: string
): Promise<{ deleted: boolean; id: string; roomNumber: string }> {
  return apiRequest(`/api/ops/rooms/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}

export function toggleRoomMaintenance(
  roomId: string,
  payload: { maintenance: boolean; maintenanceReason?: string; branchId?: string }
): Promise<unknown> {
  return apiRequest(`/api/ops/rooms/${encodeURIComponent(roomId)}/maintenance`, {
    method: 'PATCH',
    body: payload,
    requireAuth: true,
  });
}

export interface FrontDeskOverviewResponse {
  pendingArrivals: BookingRecord[];
  inHouseGuests: BookingRecord[];
  availableRooms: Array<{
    id: string;
    roomNumber: string;
    floor: string;
    categoryId: string;
    category: { id: string; name: string; basePricePerNight: number };
  }>;
  allRooms?: Array<{
    id: string;
    roomNumber: string;
    floor: string;
    status: 'AVAILABLE' | 'OCCUPIED' | 'DIRTY' | 'MAINTENANCE';
    maintenanceReason?: string | null;
    categoryId: string;
    category: { id: string; name: string; basePricePerNight: number };
  }>;
  categories: Array<{ id: string; name: string; basePricePerNight: number }>;
}

export function fetchFrontDeskOverview(branchId?: string): Promise<FrontDeskOverviewResponse> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
  return apiRequest<FrontDeskOverviewResponse>(`/api/ops/front-desk/overview${qs}`, {
    requireAuth: true,
  });
}

export function frontDeskCheckIn(
  bookingId: string,
  assignedRoomId: string,
  branchId?: string
): Promise<BookingRecord> {
  return apiRequest(`/api/ops/front-desk/bookings/${encodeURIComponent(bookingId)}/check-in`, {
    method: 'POST',
    body: { assignedRoomId, ...(branchId ? { branchId } : {}) },
    requireAuth: true,
  });
}

export function frontDeskWalkIn(
  payload: WalkInBookingInput & { branchId?: string }
): Promise<BookingRecord> {
  return apiRequest('/api/ops/front-desk/walk-in', {
    method: 'POST',
    body: payload,
    requireAuth: true,
  });
}

export function frontDeskCheckOut(bookingId: string, branchId?: string): Promise<unknown> {
  return apiRequest(`/api/ops/front-desk/bookings/${encodeURIComponent(bookingId)}/check-out`, {
    method: 'POST',
    body: branchId ? { branchId } : {},
    requireAuth: true,
  });
}

export interface HousekeepingQueueResponse {
  pendingCount: number;
  queue: Array<{
    id: string;
    status: 'DIRTY_ALERT' | 'IN_PROGRESS' | 'CLEANED';
    triggeredAt: string;
    room: { id: string; roomNumber: string; floor: string; category: { name: string } };
    booking?: { bookingRef: string; guestName: string } | null;
    branch?: { name: string };
  }>;
  recentCleaned: Array<{
    id: string;
    cleanedAt: string | null;
    room: { roomNumber: string; floor: string };
    cleanedStaff?: { fullName: string } | null;
  }>;
}

export function fetchHousekeepingQueue(branchId?: string): Promise<HousekeepingQueueResponse> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
  return apiRequest<HousekeepingQueueResponse>(`/api/ops/housekeeping/queue${qs}`, {
    requireAuth: true,
  });
}

export function markHousekeepingCleaned(logId: string, branchId?: string): Promise<unknown> {
  return apiRequest(`/api/ops/housekeeping/${encodeURIComponent(logId)}/clean`, {
    method: 'PATCH',
    body: branchId ? { branchId } : {},
    requireAuth: true,
  });
}

export interface AccountsLedgerResponse {
  totalVerifiedRevenue: number;
  totalsByMethod: Record<string, number>;
  transactions: Array<{
    id: string;
    amount: number;
    method: string;
    reference: string;
    status: string;
    verifiedAt: string | null;
    branch: { id: string; name: string; slug: string };
    booking: {
      bookingRef: string;
      guestName: string;
      guestEmail: string;
      checkInDate: string;
      checkOutDate: string;
      bookingStatus: string;
      category: { name: string };
    };
    recordedStaff?: { fullName: string } | null;
  }>;
}

export function fetchAccountsLedger(params?: {
  branchId?: string;
  method?: string;
}): Promise<AccountsLedgerResponse> {
  const qs = new URLSearchParams();
  if (params?.branchId) qs.set('branchId', params.branchId);
  if (params?.method) qs.set('method', params.method);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<AccountsLedgerResponse>(`/api/ops/accounts/ledger${query}`, {
    requireAuth: true,
  });
}
