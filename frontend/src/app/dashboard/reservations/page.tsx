'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  CalendarCheck2,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchOpsBookings, fetchPublicBranches, OpsBookingRegistryItem } from '@/lib/api';
import { formatNaira } from '@/lib/utils';
import { Branch } from '@citystar/shared';

const STATUS_TABS = [
  { id: 'ALL', label: 'All Bookings' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'PENDING_PAYMENT', label: 'Pending Payment' },
  { id: 'CHECKED_IN', label: 'Checked In' },
  { id: 'CHECKED_OUT', label: 'Checked Out' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

function badgeClass(status: string): string {
  switch (status) {
    case 'CHECKED_IN':
    case 'PAID':
      return 'bg-[#E9F3EF] text-[#134738] border-[#CBE2D9] dark:bg-[#103227] dark:text-[#8DD3BC] dark:border-[#1E5342]';
    case 'CONFIRMED':
      return 'bg-[#F8F2E4] text-[#8E6A26] border-[#E7D6B1] dark:bg-[#2A2213] dark:text-[#E5C98B] dark:border-[#4B3C1F]';
    case 'PENDING_PAYMENT':
    case 'PENDING':
    case 'PARTIAL':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50';
    case 'CHECKED_OUT':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    default:
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/50';
  }
}

export default function ReservationsRegistryPage() {
  const { staffProfile } = useAuth();
  const canFilterBranch =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [bookings, setBookings] = useState<OpsBookingRegistryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (canFilterBranch) {
      fetchPublicBranches().then(setBranches).catch(() => {});
    }
  }, [canFilterBranch]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchOpsBookings({
        branchId: canFilterBranch && branchId ? branchId : undefined,
        status,
        search: search.trim() || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setBookings(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reservations.');
    } finally {
      setLoading(false);
    }
  }, [branchId, status, search, startDate, endDate, canFilterBranch]);

  useEffect(() => {
    if (!staffProfile) return;
    const t = setTimeout(loadBookings, 180);
    return () => clearTimeout(t);
  }, [staffProfile, loadBookings]);

  const stats = useMemo(() => {
    const totalValue = bookings
      .filter((b) => b.bookingStatus !== 'CANCELLED' && b.bookingStatus !== 'EXPIRED')
      .reduce((sum, b) => sum + b.totalAmount, 0);
    return {
      total: bookings.length,
      inHouse: bookings.filter((b) => b.bookingStatus === 'CHECKED_IN').length,
      upcoming: bookings.filter(
        (b) => b.bookingStatus === 'CONFIRMED' || b.bookingStatus === 'PENDING_PAYMENT'
      ).length,
      totalValue,
    };
  }, [bookings]);

  return (
    <DashboardShell
      title="Reservations Registry"
      subtitle="Real-Time Guest Bookings, Arrival Dates & Payment Verification"
      allowedRoles={['super_admin', 'corporate_viewer', 'branch_manager', 'front_desk', 'accounts']}
      headerActions={
        <Link
          href="/dashboard/front-desk"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition"
        >
          <span>Front Desk</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      }
    >
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Matching Bookings', value: String(stats.total) },
          { label: 'In-House Guests', value: String(stats.inHouse) },
          { label: 'Upcoming / Pending', value: String(stats.upcoming) },
          { label: 'Portfolio Booking Value', value: formatNaira(stats.totalValue) },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-5 shadow-luxury"
          >
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
              {kpi.label}
            </div>
            <div className="font-serif text-2xl font-semibold text-[#0B251E] dark:text-white mt-1.5 tabular-nums">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filters Bar */}
      <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-5 shadow-luxury space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by guest name, booking reference, email, or phone..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] text-xs text-ink-primary focus:outline-none focus:border-[#1B5A48]"
            />
          </div>

          {canFilterBranch && branches.length > 0 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] text-xs font-medium text-ink-primary focus:outline-none focus:border-[#1B5A48]"
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#B8924A]" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] text-xs text-ink-primary"
            />
            <span className="text-ink-muted">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] text-xs text-ink-primary"
            />
          </div>

          <button
            type="button"
            onClick={loadBookings}
            className="p-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] text-ink-muted hover:text-[#144537] hover:border-[#1B5A48] transition"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {STATUS_TABS.map((tab) => {
            const active = status === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatus(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0D3127] text-white shadow-sm'
                    : 'bg-[#FAF9F6] dark:bg-[#0A1B16] text-ink-muted hover:text-ink-primary border border-[#EAE7DF] dark:border-[#1B3A30]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs">
          {error}
        </div>
      )}

      {/* Reservations Table */}
      <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE5] dark:border-[#17332A] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              Reservation Ledger
            </h2>
          </div>
          <span className="text-xs text-ink-muted">{bookings.length} records</span>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B5A48]" /> Loading reservations...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] dark:bg-[#0A1B16] text-[10px] uppercase tracking-[0.14em] text-[#6B7A74] dark:text-[#8AA99D] border-b border-[#EFECE5] dark:border-[#17332A]">
                <tr>
                  <th className="px-5 py-3.5">Booking Ref</th>
                  <th className="px-4 py-3.5">Guest</th>
                  <th className="px-4 py-3.5">Property &amp; Suite</th>
                  <th className="px-4 py-3.5">Check-In / Out</th>
                  <th className="px-4 py-3.5">Total</th>
                  <th className="px-4 py-3.5">Payment</th>
                  <th className="px-5 py-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EFE8] dark:divide-[#163128]">
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-ink-muted">
                      No reservations match the current filter.
                    </td>
                  </tr>
                ) : (
                  bookings.map((b) => (
                    <tr
                      key={b.id}
                      className="hover:bg-[#FAF9F6] dark:hover:bg-[#102921] transition"
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-[#144537] dark:text-[#8DD3BC]">
                        {b.bookingRef}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-ink-primary">{b.guestName}</div>
                        <div className="text-[11px] text-ink-muted">{b.guestPhone}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-ink-primary">
                          {b.categoryName}
                          {b.assignedRoomNumber && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#0D3127] text-[#E5C98B] text-[10px] font-bold">
                              Rm {b.assignedRoomNumber}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-muted">{b.branchName}</div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-ink-muted">
                        <div className="font-medium text-ink-primary">
                          {b.checkInDate} &rarr; {b.checkOutDate}
                        </div>
                        <div className="text-[10px]">
                          {b.nights} night{b.nights > 1 ? 's' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-ink-primary tabular-nums whitespace-nowrap">
                        {formatNaira(b.totalAmount)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badgeClass(
                            b.paymentStatus
                          )}`}
                        >
                          {b.paymentStatus}
                        </span>
                        <div className="text-[10px] text-ink-muted mt-0.5">
                          {b.paymentMethod.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${badgeClass(
                            b.bookingStatus
                          )}`}
                        >
                          {b.bookingStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
