'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import { Branch, TransactionPaymentMethod } from '@citystar/shared';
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
import { formatNaira } from '@/lib/utils';

const INPUT_CLASS =
  'w-full h-9 px-3 rounded-md border border-surface-border bg-surface-card text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-1 focus:ring-brand-action transition-colors duration-150 ease-out';

const LABEL_CLASS = 'block text-xs font-medium text-ink-primary';

function getToday(): string {
  return new Date().toISOString().slice(0, 10);
}
function getTomorrow(): string {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}

type RoomStatusType = 'AVAILABLE' | 'OCCUPIED' | 'DIRTY' | 'MAINTENANCE';

const STATUS_STYLE: Record<
  RoomStatusType,
  { card: string; text: string; dot: string; label: string }
> = {
  AVAILABLE: {
    card: 'bg-surface-card border-surface-border hover:border-brand-action',
    text: 'text-emerald-700 dark:text-emerald-400',
    dot: 'bg-emerald-600',
    label: 'Available',
  },
  OCCUPIED: {
    card: 'bg-surface-canvas border-surface-border',
    text: 'text-ink-primary',
    dot: 'bg-neutral-500',
    label: 'Occupied',
  },
  DIRTY: {
    card: 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900',
    text: 'text-amber-700 dark:text-amber-400',
    dot: 'bg-amber-500',
    label: 'Needs cleaning',
  },
  MAINTENANCE: {
    card: 'bg-red-50/60 dark:bg-red-950/20 border-red-200 dark:border-red-900',
    text: 'text-red-700 dark:text-red-400',
    dot: 'bg-red-600',
    label: 'Maintenance',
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
  const [wAmount, setWAmount] = useState('');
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
        setWAmount(String(res.categories[0].basePricePerNight));
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load front desk data.',
      });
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
      setFeedback({ type: 'err', text: 'Select an available room before checking in.' });
      return;
    }
    setFeedback(null);
    try {
      await frontDeskCheckIn(bookingId, selectedRoomId, branchId);
      setFeedback({ type: 'ok', text: 'Guest checked in and room marked occupied.' });
      await loadOverview();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Check-in failed.' });
    }
  };

  const handleCheckOut = async (bookingId: string, roomNumber?: string) => {
    setFeedback(null);
    try {
      await frontDeskCheckOut(bookingId, branchId);
      setFeedback({
        type: 'ok',
        text: `Guest checked out. Room ${roomNumber || ''} marked as needs cleaning.`,
      });
      await loadOverview();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Check-out failed.' });
    }
  };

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
        amountPaid: Number(wAmount || 0),
      });
      setFeedback({
        type: 'ok',
        text: `Walk-in guest checked in. Reference: ${created.bookingRef}`,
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

  const startWalkInFromRoom = (roomId: string, categoryId: string, basePrice: number) => {
    setWCategoryId(categoryId);
    setWRoomId(roomId);
    setWAmount(String(basePrice));
    setTab('walkin');
  };

  const filteredArrivals = (data?.pendingArrivals ?? []).filter((b) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return b.bookingRef.toLowerCase().includes(q) || b.guestName.toLowerCase().includes(q);
  });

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
      subtitle="Check-ins, room board, walk-in bookings, and departures"
      allowedRoles={['front_desk', 'branch_manager', 'super_admin']}
    >
      {/* Branch Switcher (Super Admin) */}
      {isSuperAdmin && branches.length > 0 && (
        <div className="bg-surface-card rounded-lg border border-surface-border px-5 py-3 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-ink-muted">Branch</span>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-8 px-3 rounded-md border border-surface-border bg-surface-card text-xs font-medium text-ink-primary focus:outline-none focus:border-brand-action"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Room Status Summary */}
      {!loading && allBranchRooms.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {(
            [
              { key: 'AVAILABLE', label: 'Available', count: statusCounts.AVAILABLE },
              { key: 'OCCUPIED', label: 'Occupied', count: statusCounts.OCCUPIED },
              { key: 'DIRTY', label: 'Needs cleaning', count: statusCounts.DIRTY },
              { key: 'MAINTENANCE', label: 'Maintenance', count: statusCounts.MAINTENANCE },
            ] as const
          ).map((item) => {
            const st = STATUS_STYLE[item.key];
            return (
              <div
                key={item.key}
                className="bg-surface-card border border-surface-border rounded-lg p-4 space-y-1"
              >
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                  <span>{item.label}</span>
                </div>
                <div className="text-2xl font-semibold tracking-tight text-ink-primary tabular-nums">
                  {item.count}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-md text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="border-b border-surface-border flex flex-wrap gap-1">
        {(
          [
            { id: 'checkin', label: `Online check-in (${data?.pendingArrivals.length ?? 0})` },
            { id: 'board', label: `Room board (${allBranchRooms.length})` },
            { id: 'walkin', label: 'Walk-in booking' },
            { id: 'inhouse', label: `In-house guests (${data?.inHouseGuests.length ?? 0})` },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-xs font-medium border-b-2 -mb-px transition-colors duration-150 ease-out tabular-nums ${
                active
                  ? 'border-brand-action text-ink-primary'
                  : 'border-transparent text-ink-muted hover:text-ink-primary'
              }`}
            >
              {t.label}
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
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search booking reference or guest name"
              className="w-full h-9 pl-9 pr-3 rounded-md bg-surface-card border border-surface-border text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-1 focus:ring-brand-action transition-colors duration-150 ease-out"
            />
          </div>

          {filteredArrivals.length === 0 ? (
            <div className="bg-surface-card rounded-lg border border-surface-border p-8 text-center text-xs text-ink-muted">
              No pending arrivals found.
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
                    className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-surface-border">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-ink-primary tabular-nums">
                            {b.bookingRef}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                              b.paymentStatus === 'PAID'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900'
                                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900'
                            }`}
                          >
                            {b.paymentStatus}
                          </span>
                          <span className="text-xs text-ink-muted">{b.category?.name}</span>
                        </div>
                        <div className="text-sm font-semibold text-ink-primary">{b.guestName}</div>
                        <div className="text-xs text-ink-muted tabular-nums">
                          {b.checkInDate.slice(0, 10)} to {b.checkOutDate.slice(0, 10)} &middot;{' '}
                          <span className="font-medium text-ink-primary">
                            {formatNaira(b.totalAmount)}
                          </span>{' '}
                          &middot; {b.guestPhone}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!pickedRoom}
                        onClick={() => handleCheckIn(b.id)}
                        className="h-9 px-4 rounded-md bg-brand-action text-ink-inverse text-xs font-medium hover:bg-brand-action-hover disabled:opacity-40 transition-colors duration-150 ease-out whitespace-nowrap tabular-nums"
                      >
                        {pickedRoom ? `Check in to Room ${pickedRoom.roomNumber}` : 'Select a room'}
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs text-ink-muted">
                        <span className="font-medium text-ink-primary">
                          Assign room ({b.category?.name})
                        </span>
                        <span className="tabular-nums">
                          {cleanRooms.length} of {categoryRooms.length} available
                        </span>
                      </div>

                      {categoryRooms.length === 0 ? (
                        <div className="text-xs text-ink-muted py-2">
                          No physical rooms configured in this category.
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
                                className={`p-3 rounded-md border text-left transition-colors duration-150 ease-out ${
                                  isSelected
                                    ? 'bg-brand-action text-ink-inverse border-brand-action'
                                    : isAvailable
                                    ? `${st.card} cursor-pointer`
                                    : `${st.card} opacity-60 cursor-not-allowed`
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={`text-xs font-semibold tabular-nums ${
                                      isSelected ? 'text-ink-inverse' : 'text-ink-primary'
                                    }`}
                                  >
                                    Room {r.roomNumber}
                                  </span>
                                  {isSelected && <Check className="w-3.5 h-3.5" />}
                                </div>
                                <div
                                  className={`text-[11px] mt-0.5 ${
                                    isSelected ? 'text-ink-inverse/80' : st.text
                                  }`}
                                >
                                  {st.label}
                                </div>
                                <div
                                  className={`text-[11px] mt-0.5 ${
                                    isSelected ? 'text-ink-inverse/70' : 'text-ink-muted'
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
                className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-surface-border pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-ink-primary">{cat.name}</h3>
                    <div className="text-xs text-ink-muted tabular-nums">
                      {formatNaira(cat.basePricePerNight)} / night &middot; {catRooms.length} rooms
                    </div>
                  </div>
                  <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {catRooms.filter((r) => r.status === 'AVAILABLE').length} available
                  </div>
                </div>

                {catRooms.length === 0 ? (
                  <div className="text-xs text-ink-muted">No physical rooms in this category.</div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                    {catRooms.map((r) => {
                      const st = STATUS_STYLE[r.status];
                      const guest = inHouseByRoomId.get(r.id);
                      return (
                        <div
                          key={r.id}
                          className={`p-3 rounded-md border flex flex-col justify-between gap-2.5 ${st.card}`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-ink-primary tabular-nums">
                              Room {r.roomNumber}
                            </div>
                            <div className={`text-[11px] mt-0.5 ${st.text}`}>{st.label}</div>
                            <div className="text-[11px] text-ink-muted mt-0.5">{r.floor}</div>
                            {guest && (
                              <div className="text-xs font-medium text-ink-primary mt-1.5 truncate">
                                {guest.guestName}
                              </div>
                            )}
                          </div>

                          {r.status === 'AVAILABLE' && (
                            <button
                              type="button"
                              onClick={() =>
                                startWalkInFromRoom(r.id, cat.id, cat.basePricePerNight)
                              }
                              className="w-full h-7 rounded border border-surface-border bg-surface-card text-[11px] font-medium text-ink-primary hover:border-brand-action hover:text-brand-action transition-colors duration-150 ease-out"
                            >
                              Walk-in
                            </button>
                          )}

                          {r.status === 'OCCUPIED' && guest && (
                            <button
                              type="button"
                              onClick={() => handleCheckOut(guest.id, r.roomNumber)}
                              className="w-full h-7 rounded border border-red-200 dark:border-red-900 bg-surface-card text-[11px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors duration-150 ease-out"
                            >
                              Check out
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
          className="bg-surface-card rounded-lg border border-surface-border p-6 space-y-6 max-w-4xl"
        >
          <div className="border-b border-surface-border pb-3">
            <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
              Walk-in booking
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Assign an available room, record payment, and check in the guest
            </p>
          </div>

          {/* Step 1: Room Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Room category</label>
              <select
                required
                value={wCategoryId}
                onChange={(e) => {
                  const id = e.target.value;
                  setWCategoryId(id);
                  setWRoomId('');
                  const cat = data?.categories.find((c) => c.id === id);
                  if (cat) setWAmount(String(cat.basePricePerNight));
                }}
                className={INPUT_CLASS}
              >
                {data?.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({formatNaira(c.basePricePerNight)} / night)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 2: Physical Room Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className={LABEL_CLASS}>Select room</label>
              <span className="text-xs text-ink-muted tabular-nums">
                {walkInRooms.filter((r) => r.status === 'AVAILABLE').length} available
              </span>
            </div>

            {walkInRooms.length === 0 ? (
              <div className="text-xs text-ink-muted py-2">No rooms in this category.</div>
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
                      className={`p-3 rounded-md border text-left transition-colors duration-150 ease-out ${
                        isSelected
                          ? 'bg-brand-action text-ink-inverse border-brand-action'
                          : isAvailable
                          ? `${st.card} cursor-pointer`
                          : `${st.card} opacity-60 cursor-not-allowed`
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            isSelected ? 'text-ink-inverse' : 'text-ink-primary'
                          }`}
                        >
                          Room {r.roomNumber}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          isSelected ? 'text-ink-inverse/80' : st.text
                        }`}
                      >
                        {st.label}
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          isSelected ? 'text-ink-inverse/70' : 'text-ink-muted'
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

          {/* Step 3: Guest & Stay Details */}
          <div className="pt-2 border-t border-surface-border space-y-4">
            <div className="text-xs font-semibold text-ink-primary">Guest and payment details</div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Guest full name</label>
                <input
                  type="text"
                  required
                  value={wName}
                  onChange={(e) => setWName(e.target.value)}
                  placeholder="Full name"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Phone number</label>
                <input
                  type="tel"
                  required
                  value={wPhone}
                  onChange={(e) => setWPhone(e.target.value)}
                  placeholder="+234 800 000 0000"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Email (optional)</label>
                <input
                  type="email"
                  value={wEmail}
                  onChange={(e) => setWEmail(e.target.value)}
                  placeholder="guest@example.com"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className={LABEL_CLASS}>Check-in</label>
                  <input
                    type="date"
                    required
                    value={wCheckIn}
                    onChange={(e) => setWCheckIn(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLASS}>Check-out</label>
                  <input
                    type="date"
                    required
                    value={wCheckOut}
                    onChange={(e) => setWCheckOut(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Payment method</label>
                <select
                  value={wPayMethod}
                  onChange={(e) => setWPayMethod(e.target.value as TransactionPaymentMethod)}
                  className={INPUT_CLASS}
                >
                  <option value="POS">POS Terminal</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Amount paid (₦)</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={wAmount}
                  onChange={(e) => setWAmount(e.target.value)}
                  placeholder="0"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className={LABEL_CLASS}>Payment reference (optional)</label>
                <input
                  type="text"
                  value={wRef}
                  onChange={(e) => setWRef(e.target.value)}
                  placeholder="POS receipt or bank transfer reference"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-surface-border flex items-center justify-between gap-3">
            <span className="text-xs text-ink-muted">
              {wRoomId ? 'Ready to check in guest' : 'Select an available room above to continue'}
            </span>
            <button
              type="submit"
              disabled={submitting || !wRoomId}
              className="h-9 px-4 rounded-md bg-brand-action text-ink-inverse text-xs font-medium hover:bg-brand-action-hover disabled:opacity-40 transition-colors duration-150 ease-out"
            >
              {submitting ? 'Processing...' : 'Complete payment and check in'}
            </button>
          </div>
        </form>
      ) : (
        <section className="bg-surface-card rounded-lg border border-surface-border overflow-hidden">
          {(data?.inHouseGuests ?? []).length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              No in-house guests currently checked in.
            </div>
          ) : (
            <div className="divide-y divide-surface-border">
              {data?.inHouseGuests.map((g) => (
                <div
                  key={g.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface-canvas/60 transition-colors duration-150 ease-out"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="px-2 py-0.5 rounded bg-surface-canvas border border-surface-border font-semibold text-xs text-ink-primary tabular-nums">
                        Room {g.assignedRoom?.roomNumber || '—'}
                      </span>
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        {g.bookingRef}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-ink-primary">{g.guestName}</div>
                    <div className="text-xs text-ink-muted tabular-nums">
                      {g.category?.name} &middot; Check-out {g.checkOutDate.slice(0, 10)} &middot;{' '}
                      {g.guestPhone}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCheckOut(g.id, g.assignedRoom?.roomNumber)}
                    className="h-9 px-3.5 rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors duration-150 ease-out whitespace-nowrap"
                  >
                    Check out
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </DashboardShell>
  );
}
