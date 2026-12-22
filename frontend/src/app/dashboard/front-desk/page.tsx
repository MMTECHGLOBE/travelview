'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BedDouble,
  CheckCircle2,
  DoorClosed,
  DoorOpen,
  LayoutGrid,
  Loader2,
  Lock,
  Search,
  Sparkles,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { Branch, TransactionPaymentMethod } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import {
  fetchFrontDeskOverview,
  fetchPublicBranches,
  frontDeskCheckIn,
  frontDeskCheckOut,
  frontDeskWalkIn,
  FrontDeskOverviewResponse,
} from '@/lib/api';
import { formatNaira, formatPaymentStatus } from '@/lib/utils';

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-card text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition';

function getToday(): string {
  return new Date().toISOString().slice(0, 10);
}
function getTomorrow(): string {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}
function addDaysToDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}
function calcNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 1;
  const diff =
    new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime();
  return Math.max(1, Math.round(diff / 86_400_000));
}

type RoomStatusType = 'AVAILABLE' | 'OCCUPIED' | 'DIRTY' | 'MAINTENANCE';

const STATUS_STYLE: Record<
  RoomStatusType,
  { card: string; badge: string; label: string }
> = {
  AVAILABLE: {
    card: 'bg-brand-action-subtle/70 border-brand-action/30 hover:border-brand-action',
    badge: 'text-brand-action',
    label: 'CLEAN & READY',
  },
  OCCUPIED: {
    card: 'bg-sky-50 border-sky-200',
    badge: 'text-sky-700',
    label: 'GUEST INSIDE',
  },
  DIRTY: {
    card: 'bg-amber-50 border-amber-200',
    badge: 'text-amber-700',
    label: 'NEEDS CLEANING',
  },
  MAINTENANCE: {
    card: 'bg-red-50 border-red-200',
    badge: 'text-red-700',
    label: 'UNDER REPAIR',
  },
};

export default function FrontDeskDashboardPage() {
  const { staffProfile } = useAuth();
  const isSuperAdmin = staffProfile?.role === 'super_admin';

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [tab, setTab] = useState<'checkin' | 'board' | 'walkin' | 'inhouse'>('checkin');
  const [data, setData] = useState<FrontDeskOverviewResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roomPickMap, setRoomPickMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Walk-in form
  const [wCategoryId, setWCategoryId] = useState('');
  const [wRoomId, setWRoomId] = useState('');
  const [wName, setWName] = useState('');
  const [wPhone, setWPhone] = useState('');
  const [wEmail, setWEmail] = useState('');
  const [wCheckIn, setWCheckIn] = useState(getToday());
  const [wCheckOut, setWCheckOut] = useState(getTomorrow());
  const [wPayMethod, setWPayMethod] = useState<TransactionPaymentMethod>('POS');
  const [wRef, setWRef] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!staffProfile) return;
    if (isSuperAdmin) {
      fetchPublicBranches().then((list) => {
        setBranches(list);
        if (list[0]) setBranchId(list[0].id);
      });
    } else if (staffProfile.branchId) {
      setBranchId(staffProfile.branchId);
    }
  }, [staffProfile, isSuperAdmin]);

  const loadOverview = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    try {
      const res = await fetchFrontDeskOverview(branchId);
      setData(res);
      if (!wCategoryId && res.categories[0]) {
        setWCategoryId(res.categories[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load front desk.' });
    } finally {
      setLoading(false);
    }
  }, [branchId, wCategoryId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleCheckIn = async (bookingId: string) => {
    const selectedRoomId = roomPickMap[bookingId];
    if (!selectedRoomId) {
      setFeedback({ type: 'err', text: 'Please pick a clean room first before checking the guest in.' });
      return;
    }
    setFeedback(null);
    try {
      await frontDeskCheckIn(bookingId, selectedRoomId, branchId);
      setFeedback({ type: 'ok', text: 'Guest is now checked in.' });
      await loadOverview();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not check guest in.' });
    }
  };

  const handleCheckOut = async (bookingId: string, roomNumber?: string) => {
    setFeedback(null);
    try {
      await frontDeskCheckOut(bookingId, branchId);
      setFeedback({
        type: 'ok',
        text: `Guest checked out. Housekeeping has been told to clean Room ${roomNumber || ''}.`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not check guest out.' });
    }
  };

  const selectedWalkInCategory = data?.categories.find((c) => c.id === wCategoryId) ?? null;
  const walkInNights = calcNights(wCheckIn, wCheckOut);
  const calculatedWalkInAmount = selectedWalkInCategory
    ? Number(selectedWalkInCategory.basePricePerNight) * walkInNights
    : 0;

  const handleWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !wCategoryId || !wRoomId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await frontDeskWalkIn({
        branchId,
        categoryId: wCategoryId,
        assignedRoomId: wRoomId,
        guestName: wName,
        guestPhone: wPhone,
        guestEmail: wEmail || '',
        checkInDate: wCheckIn,
        checkOutDate: wCheckOut,
        paymentMethod: wPayMethod,
        paymentReference: wRef || undefined,
        amountPaid: calculatedWalkInAmount,
      });
      setFeedback({
        type: 'ok',
        text: `Walk-in guest checked in! Booking code: ${created.bookingRef}`,
      });
      setWName('');
      setWPhone('');
      setWEmail('');
      setWRef('');
      setWRoomId('');
      await loadOverview();
      setTab('inhouse');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Walk-in failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const startWalkInFromRoom = (roomId: string, categoryId: string) => {
    setWCategoryId(categoryId);
    setWRoomId(roomId);
    setTab('walkin');
  };

  const filteredArrivals = (data?.pendingArrivals ?? []).filter((b) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return b.bookingRef.toLowerCase().includes(q) || b.guestName.toLowerCase().includes(q);
  });

  // Fallback to availableRooms if allRooms isn't returned by an older backend
  const allBranchRooms =
    data?.allRooms ??
    (data?.availableRooms ?? []).map((r) => ({ ...r, status: 'AVAILABLE' as const }));

  const statusCounts = allBranchRooms.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    { AVAILABLE: 0, OCCUPIED: 0, DIRTY: 0, MAINTENANCE: 0 } as Record<RoomStatusType, number>
  );

  const inHouseByRoomId = new Map(
    (data?.inHouseGuests ?? [])
      .filter((g) => g.assignedRoomId)
      .map((g) => [g.assignedRoomId as string, g])
  );

  const walkInRooms = allBranchRooms.filter((r) => r.categoryId === wCategoryId);

  return (
    <DashboardShell
      title="Front Desk"
      subtitle="Check guests in, check guests out, and see room status"
      allowedRoles={['front_desk', 'branch_manager', 'super_admin']}
    >
      {isSuperAdmin && branches.length > 0 && (
        <div className="bg-surface-card rounded-2xl border border-surface-border px-5 py-3.5 shadow-luxury flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Choose a Branch
          </span>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-surface-border text-xs font-semibold bg-surface-canvas text-ink-primary focus:outline-none focus:border-[#1B5A48]"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Color-Coded Room Status Legend & Live Counts */}
      {!loading && allBranchRooms.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-surface-card border border-[#CBE2D9] dark:border-[#1E4D3E] rounded-2xl p-4 shadow-luxury flex items-center justify-between">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#134738] dark:text-[#8DD3BC]">Clean &amp; Ready</div>
              <div className="font-serif text-2xl font-semibold text-ink-primary mt-1 tabular-nums">{statusCounts.AVAILABLE}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#E9F3EF] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="bg-surface-card border border-[#E7D6B1] dark:border-[#4B3C1F] rounded-2xl p-4 shadow-luxury flex items-center justify-between">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9A7228] dark:text-[#E5C98B]">Guest Inside</div>
              <div className="font-serif text-2xl font-semibold text-ink-primary mt-1 tabular-nums">{statusCounts.OCCUPIED}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#FBF6EA] dark:bg-[#231D14] text-[#B8924A] flex items-center justify-center">
              <BedDouble className="w-4 h-4" />
            </div>
          </div>
          <div className="bg-surface-card border border-amber-200 dark:border-amber-800/50 rounded-2xl p-4 shadow-luxury flex items-center justify-between">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300">Needs Cleaning</div>
              <div className="font-serif text-2xl font-semibold text-ink-primary mt-1 tabular-nums">{statusCounts.DIRTY}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div className="bg-surface-card border border-red-200 dark:border-red-900/50 rounded-2xl p-4 shadow-luxury flex items-center justify-between">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-red-700 dark:text-red-300">Under Repair</div>
              <div className="font-serif text-2xl font-semibold text-ink-primary mt-1 tabular-nums">{statusCounts.MAINTENANCE}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-brand-action-subtle border-brand-action/35 text-ink-primary'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Tabs */}
      <div className="bg-surface-card rounded-2xl border border-surface-border p-2 shadow-luxury inline-flex flex-wrap gap-1.5">
        {[
          { id: 'checkin' as const, label: `Arriving Guests (${data?.pendingArrivals.length ?? 0})`, icon: DoorOpen },
          { id: 'board' as const, label: `All Rooms (${allBranchRooms.length})`, icon: LayoutGrid },
          { id: 'walkin' as const, label: 'Walk-In Guest', icon: UserPlus },
          { id: 'inhouse' as const, label: `Guests Staying Now (${data?.inHouseGuests.length ?? 0})`, icon: DoorClosed },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-[#0D3127] text-white shadow-sm'
                  : 'text-ink-muted hover:bg-surface-canvas hover:text-ink-primary'
              }`}
            >
              <Icon className={`w-4 h-4 ${tab === t.id ? 'text-[#E5C98B]' : ''}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-brand-action" /> Loading front desk...
        </div>
      ) : tab === 'checkin' ? (
        <section className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-brand-action absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by booking code (e.g. DMT-2026-...) or guest name"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-surface-card border border-surface-border text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition"
            />
          </div>

          {filteredArrivals.length === 0 ? (
            <div className="bg-surface-card rounded-2xl border border-surface-border p-6 text-center text-xs text-ink-muted">
              No guests are waiting to check in right now.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredArrivals.map((b) => {
                const categoryRooms = allBranchRooms.filter((r) => r.categoryId === b.categoryId);
                const cleanRooms = categoryRooms.filter((r) => r.status === 'AVAILABLE');
                const pickedId = roomPickMap[b.id] || '';
                const pickedRoom = cleanRooms.find((r) => r.id === pickedId);

                return (
                  <div
                    key={b.id}
                    className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-sm space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-border">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-sm text-ink-primary">{b.bookingRef}</span>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-brand-action-subtle text-brand-action border border-brand-action/30">
                            {formatPaymentStatus(b.paymentStatus)}
                          </span>
                          <span className="text-xs text-ink-muted">• {b.category?.name}</span>
                        </div>
                        <div className="text-base font-bold text-ink-primary">{b.guestName}</div>
                        <div className="text-xs text-ink-muted">
                          {b.checkInDate.slice(0, 10)} to {b.checkOutDate.slice(0, 10)} •{' '}
                          <strong className="text-ink-primary">{formatNaira(b.totalAmount)}</strong> • {b.guestPhone}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!pickedRoom}
                        onClick={() => handleCheckIn(b.id)}
                        className="px-5 py-3 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover disabled:opacity-40 transition shadow-sm whitespace-nowrap"
                      >
                        {pickedRoom ? `Check In → Room ${pickedRoom.roomNumber}` : 'Select a Room Below'}
                      </button>
                    </div>

                    {/* Visual Click-to-Assign Room Grid for this Category */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-ink-muted">
                        <span className="font-semibold uppercase tracking-wider">
                          Choose a Clean Room ({b.category?.name})
                        </span>
                        <span>
                          {cleanRooms.length} of {categoryRooms.length} ready
                        </span>
                      </div>

                      {categoryRooms.length === 0 ? (
                        <div className="text-xs text-ink-muted py-2">
                          No rooms have been added for this room type yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                          {categoryRooms.map((r) => {
                            const isAvailable = r.status === 'AVAILABLE';
                            const isSelected = pickedId === r.id;
                            const st = STATUS_STYLE[r.status];

                            return (
                              <button
                                key={r.id}
                                type="button"
                                disabled={!isAvailable}
                                onClick={() =>
                                  setRoomPickMap((prev) => ({
                                    ...prev,
                                    [b.id]: isSelected ? '' : r.id,
                                  }))
                                }
                                className={`p-3 rounded-xl border text-left transition ${
                                  isSelected
                                    ? 'bg-brand-navy text-ink-inverse border-brand-navy ring-2 ring-brand-action shadow-md'
                                    : isAvailable
                                    ? `${st.card} cursor-pointer`
                                    : `${st.card} opacity-65 cursor-not-allowed`
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={`text-xs font-bold ${
                                      isSelected ? 'text-ink-inverse' : 'text-ink-primary'
                                    }`}
                                  >
                                    Room {r.roomNumber}
                                  </span>
                                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-brand-action" />}
                                </div>
                                <div
                                  className={`text-[10px] font-bold mt-0.5 ${
                                    isSelected ? 'text-brand-action' : st.badge
                                  }`}
                                >
                                  {st.label}
                                </div>
                                <div
                                  className={`text-[10px] mt-1 ${
                                    isSelected ? 'text-ink-inverse/75' : 'text-ink-muted'
                                  }`}
                                >
                                  {r.floor}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : tab === 'board' ? (
        <section className="space-y-4">
          {(data?.categories ?? []).map((cat) => {
            const catRooms = allBranchRooms.filter((r) => r.categoryId === cat.id);
            return (
              <div
                key={cat.id}
                className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-bold text-sm text-ink-primary">{cat.name}</h3>
                    <div className="text-xs text-ink-muted">
                      {formatNaira(cat.basePricePerNight)} / night • {catRooms.length} rooms
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-brand-action">
                    {catRooms.filter((r) => r.status === 'AVAILABLE').length} Clean &amp; Ready
                  </div>
                </div>

                {catRooms.length === 0 ? (
                  <div className="text-xs text-ink-muted py-2">No rooms in this room type yet.</div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                    {catRooms.map((r) => {
                      const st = STATUS_STYLE[r.status];
                      const guest = inHouseByRoomId.get(r.id);
                      return (
                        <div
                          key={r.id}
                          className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${st.card}`}
                        >
                          <div>
                            <div className="text-xs font-bold text-ink-primary">Room {r.roomNumber}</div>
                            <div className={`text-[10px] font-bold mt-0.5 ${st.badge}`}>{st.label}</div>
                            <div className="text-[10px] text-ink-muted mt-0.5">{r.floor}</div>
                            {guest && (
                              <div className="text-[11px] font-semibold text-ink-primary mt-1.5 truncate">
                                {guest.guestName}
                              </div>
                            )}
                          </div>

                          {r.status === 'AVAILABLE' && (
                            <button
                              type="button"
                              onClick={() => startWalkInFromRoom(r.id, cat.id)}
                              className="w-full py-1.5 rounded-lg bg-surface-card border border-surface-border text-[10px] font-bold text-ink-primary hover:border-brand-action hover:text-brand-action transition"
                            >
                              + Walk-In
                            </button>
                          )}

                          {r.status === 'OCCUPIED' && guest && (
                            <button
                              type="button"
                              onClick={() => handleCheckOut(guest.id, r.roomNumber)}
                              className="w-full py-1.5 rounded-lg bg-white border border-red-200 text-[10px] font-bold text-red-700 hover:bg-red-50 transition"
                            >
                              Check Out
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ) : tab === 'walkin' ? (
        <form
          onSubmit={handleWalkIn}
          className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-5 max-w-4xl"
        >
          <h2 className="font-bold text-base text-ink-primary">Check In a Walk-In Guest</h2>

          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              1. Choose Room Type
            </label>
            <select
              required
              value={wCategoryId}
              onChange={(e) => {
                const id = e.target.value;
                setWCategoryId(id);
                setWRoomId('');
              }}
              className={`w-full sm:w-80 ${INPUT_CLASS}`}
            >
              {data?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {formatNaira(c.basePricePerNight)}/night
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              2. Pick a Clean Room
            </label>
            {walkInRooms.length === 0 ? (
              <div className="text-xs text-ink-muted">No rooms in this category.</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {walkInRooms.map((r) => {
                  const isAvailable = r.status === 'AVAILABLE';
                  const isSelected = wRoomId === r.id;
                  const st = STATUS_STYLE[r.status];
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => setWRoomId(isSelected ? '' : r.id)}
                      className={`p-3 rounded-xl border text-left transition ${
                        isSelected
                          ? 'bg-brand-navy text-ink-inverse border-brand-navy ring-2 ring-brand-action shadow-md'
                          : isAvailable
                          ? `${st.card} cursor-pointer`
                          : `${st.card} opacity-65 cursor-not-allowed`
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold ${isSelected ? 'text-ink-inverse' : 'text-ink-primary'}`}>
                          Room {r.roomNumber}
                        </span>
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-brand-action" />}
                      </div>
                      <div className={`text-[10px] font-bold mt-0.5 ${isSelected ? 'text-brand-action' : st.badge}`}>
                        {st.label}
                      </div>
                      <div className={`text-[10px] mt-1 ${isSelected ? 'text-ink-inverse/75' : 'text-ink-muted'}`}>
                        {r.floor}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              3. Guest Details &amp; Payment
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={wName}
                onChange={(e) => setWName(e.target.value)}
                placeholder="Guest Full Name"
                className={INPUT_CLASS}
              />
              <input
                type="tel"
                required
                value={wPhone}
                onChange={(e) => setWPhone(e.target.value)}
                placeholder="Phone Number"
                className={INPUT_CLASS}
              />
              <input
                type="email"
                value={wEmail}
                onChange={(e) => setWEmail(e.target.value)}
                placeholder="Guest Email (optional)"
                className={INPUT_CLASS}
              />
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Check-In Date
                  </label>
                  <input
                    type="date"
                    required
                    value={wCheckIn}
                    onChange={(e) => {
                      const nextIn = e.target.value;
                      setWCheckIn(nextIn);
                      if (nextIn && wCheckOut <= nextIn) {
                        setWCheckOut(addDaysToDate(nextIn, 1));
                      }
                    }}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Check-Out Date
                  </label>
                  <input
                    type="date"
                    required
                    min={addDaysToDate(wCheckIn, 1)}
                    value={wCheckOut}
                    onChange={(e) => {
                      const nextOut = e.target.value;
                      if (nextOut && nextOut <= wCheckIn) {
                        setWCheckOut(addDaysToDate(wCheckIn, 1));
                      } else {
                        setWCheckOut(nextOut);
                      }
                    }}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Payment Method
                </label>
                <select
                  value={wPayMethod}
                  onChange={(e) => setWPayMethod(e.target.value as TransactionPaymentMethod)}
                  className={`w-full ${INPUT_CLASS}`}
                >
                  <option value="POS">POS Card</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  <span>Total Amount (Automatic)</span>
                  <span className="inline-flex items-center gap-1 text-[#134738] dark:text-[#8DD3BC]">
                    <Lock className="w-3 h-3" /> Locked
                  </span>
                </label>
                <div
                  aria-readonly="true"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs flex items-center justify-between gap-2 cursor-not-allowed select-none"
                >
                  <span className="font-bold text-sm text-ink-primary tabular-nums">
                    {formatNaira(calculatedWalkInAmount)}
                  </span>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {selectedWalkInCategory
                      ? `${formatNaira(selectedWalkInCategory.basePricePerNight)} × ${walkInNights} night${walkInNights > 1 ? 's' : ''}`
                      : `${walkInNights} night${walkInNights > 1 ? 's' : ''}`}
                  </span>
                </div>
              </div>
              <input
                type="text"
                value={wRef}
                onChange={(e) => setWRef(e.target.value)}
                placeholder="Receipt or Transfer Number (optional)"
                className={`sm:col-span-2 ${INPUT_CLASS}`}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !wRoomId}
            className="px-5 py-3 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover disabled:opacity-40 transition"
          >
            {submitting ? 'Checking guest in...' : 'Save Payment & Check In Guest'}
          </button>
        </form>
      ) : (
        <section className="space-y-3">
          {(data?.inHouseGuests ?? []).length === 0 ? (
            <div className="bg-surface-card rounded-2xl border border-surface-border p-6 text-center text-xs text-ink-muted">
              No guests are staying in the hotel right now.
            </div>
          ) : (
            data?.inHouseGuests.map((g) => (
              <div
                key={g.id}
                className="bg-surface-card rounded-2xl border border-surface-border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-brand-action-subtle text-brand-action border border-brand-action/30 font-bold text-xs">
                      Room {g.assignedRoom?.roomNumber || '—'}
                    </span>
                    <span className="font-mono text-xs text-ink-muted">{g.bookingRef}</span>
                  </div>
                  <div className="font-bold text-sm text-ink-primary">{g.guestName}</div>
                  <div className="text-xs text-ink-muted">
                    {g.category?.name} • Out: {g.checkOutDate.slice(0, 10)} • {g.guestPhone}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCheckOut(g.id, g.assignedRoom?.roomNumber)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 text-ink-inverse text-xs font-bold hover:bg-red-700 transition"
                >
                  <CheckCircle2 className="w-4 h-4" /> Check Out Guest
                </button>
              </div>
            ))
          )}
        </section>
      )}
    </DashboardShell>
  );
}
