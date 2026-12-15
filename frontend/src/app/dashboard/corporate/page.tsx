'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BedDouble,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  DoorOpen,
  KeyRound,
  Loader2,
  LogIn,
  LogOut as LogOutIcon,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import {
  BookingSourcesDonut,
  OccupancyTrendChart,
  RevenueAreaChart,
  RoomStatusVisual,
} from '@/components/dashboard/LuxuryCharts';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { CommandCenterResponse, fetchCommandCenter } from '@/lib/api';
import { formatNaira } from '@/lib/utils';

type DatePreset = 'today' | '7d' | '30d' | 'custom';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getFormattedToday(): string {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function statusBadgeStyle(status: string): string {
  switch (status) {
    case 'CHECKED_IN':
    case 'PAID':
    case 'SUCCESS':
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

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, ' ');
}

export default function OperationsCommandCenterPage() {
  const { staffProfile } = useAuth();
  const { settings } = useSiteSettings();
  const isSuperAdmin = staffProfile?.role === 'super_admin';
  const isCorporateViewer = staffProfile?.role === 'corporate_viewer';
  const canFilterBranch = isSuperAdmin || isCorporateViewer;

  const [preset, setPreset] = useState<DatePreset>('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(Date.now() - 29 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');

  const [data, setData] = useState<CommandCenterResponse | null>(null);
  const [allBranches, setAllBranches] = useState<Array<{ id: string; name: string; state: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCommandCenter = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await fetchCommandCenter({
          preset,
          ...(preset === 'custom' ? { startDate: customStart, endDate: customEnd } : {}),
          ...(canFilterBranch && selectedBranchId ? { branchId: selectedBranchId } : {}),
        });
        setData(res);
        if (!selectedBranchId && res.branches.length > 0) {
          setAllBranches(res.branches.map((b) => ({ id: b.id, name: b.name, state: b.state })));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load hotel operations overview.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [preset, customStart, customEnd, selectedBranchId, canFilterBranch]
  );

  useEffect(() => {
    if (staffProfile) {
      loadCommandCenter();
    }
  }, [staffProfile, loadCommandCenter]);

  const firstName = useMemo(() => {
    const raw = staffProfile?.fullName?.trim() || 'Executive';
    return raw.split(' ')[0];
  }, [staffProfile?.fullName]);

  const activePropertyName = useMemo(() => {
    if (staffProfile?.branch) return staffProfile.branch.name;
    if (selectedBranchId) {
      return allBranches.find((b) => b.id === selectedBranchId)?.name || 'Selected Property';
    }
    return 'All Properties · Corporate HQ';
  }, [staffProfile?.branch, selectedBranchId, allBranches]);

  const avgDailyRevenue = useMemo(() => {
    if (!data || data.revenueSeries.length === 0) return 0;
    return Math.round(data.kpis.totalRevenue / data.revenueSeries.length);
  }, [data]);

  const avgPeriodOccupancy = useMemo(() => {
    if (!data || data.occupancySeries.length === 0) return 0;
    const sum = data.occupancySeries.reduce((acc, p) => acc + p.occupancyRate, 0);
    return Math.round((sum / data.occupancySeries.length) * 10) / 10;
  }, [data]);

  const kpis = data?.kpis;

  return (
    <DashboardShell
      title="Operations Command Centre"
      subtitle={`${settings.websiteName} · Real-Time Property Intelligence`}
      allowedRoles={['super_admin', 'corporate_viewer', 'branch_manager']}
      headerActions={
        <button
          type="button"
          onClick={() => loadCommandCenter(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E3DA] dark:border-[#19372E] bg-[#FAF9F6] dark:bg-[#0F2720] text-xs font-semibold text-[#0D3127] dark:text-[#E5EFEA] hover:border-[#1B5A48] transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      }
    >
      {isCorporateViewer && (
        <div className="p-4 rounded-2xl bg-[#FBF7EE] dark:bg-[#231D12] border border-[#E6D4AE] dark:border-[#493B20] text-[#6B501B] dark:text-[#E5C98B] text-xs flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 flex-shrink-0 text-[#B8924A]" />
          <span>
            Signed in with <strong>Corporate Viewer (Executive Read-Only)</strong> privileges.
          </span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium">
          {error}
        </div>
      )}

      {/* 1. Executive Greeting Banner & Date Filter Controls */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A2920] via-[#0F392D] to-[#144738] text-white p-6 sm:p-8 shadow-luxury border border-[#1E5947]/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#C5A059]/10 blur-3xl"
        />
        <div className="relative flex flex-col xl:flex-row xl:items-end justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#C5A059]/35 text-[11px] font-medium tracking-wide text-[#E5C98B]">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Operations · {data?.hotelStatus.activeBranches ?? 0} Active{' '}
                {(data?.hotelStatus.activeBranches ?? 0) === 1 ? 'Property' : 'Properties'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-white/75">
                <Calendar className="w-3.5 h-3.5 text-[#C5A059]" />
                {getFormattedToday()}
              </span>
            </div>

            <div>
              <h2 className="font-serif text-2xl sm:text-3xl lg:text-[34px] font-normal tracking-tight text-white leading-tight">
                {getGreeting()}, {firstName}
              </h2>
              <p className="text-xs sm:text-sm text-[#B8D2C8] mt-1">
                {settings.websiteName} &mdash;{' '}
                <span className="text-white font-medium">{activePropertyName}</span>
                {data && (
                  <span className="text-white/70">
                    {' '}
                    · {data.hotelStatus.operationalRooms} operational suites online
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Date Range & Property Filters */}
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
            {canFilterBranch && allBranches.length > 1 && (
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs font-medium text-white focus:outline-none focus:border-[#C5A059] transition"
              >
                <option value="" className="text-[#0B251E]">
                  All Properties ({allBranches.length})
                </option>
                {allBranches.map((b) => (
                  <option key={b.id} value={b.id} className="text-[#0B251E]">
                    {b.name} ({b.state})
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex items-center p-1 rounded-xl bg-black/25 border border-white/10">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                  { id: 'custom', label: 'Custom' },
                ] as Array<{ id: DatePreset; label: string }>
              ).map((tab) => {
                const active = preset === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreset(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      active
                        ? 'bg-white text-[#0B2B22] shadow-sm'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {preset === 'custom' && (
              <div className="flex items-center gap-2 bg-black/20 px-3 py-1.5 rounded-xl border border-white/15">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="bg-transparent text-xs text-white focus:outline-none [color-scheme:dark]"
                />
                <span className="text-white/50 text-xs">to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="bg-transparent text-xs text-white focus:outline-none [color-scheme:dark]"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {loading && !data ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-ink-muted">
          <Loader2 className="w-6 h-6 animate-spin text-[#1B5A48]" />
          <span className="text-xs font-medium tracking-wide">
            Loading live property metrics &amp; reservations...
          </span>
        </div>
      ) : (
        <>
          {/* 2. Six Premium KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {/* KPI 1: Total Revenue */}
            <div className="group bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7A74] dark:text-[#8AA99D]">
                    Total Revenue
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B251E] dark:text-white mt-2 tabular-nums">
                    {formatNaira(kpis?.totalRevenue ?? 0)}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#EEF5F2] dark:bg-[#13382C] border border-[#D4E6DF] dark:border-[#215242] flex items-center justify-center text-[#134738] dark:text-[#8DD3BC]">
                  <Wallet className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pt-3 border-t border-[#F0EDE6] dark:border-[#163128]">
                <span className="text-ink-muted">
                  {kpis?.paymentsCount ?? 0} verified payment{(kpis?.paymentsCount ?? 0) === 1 ? '' : 's'}
                </span>
                {kpis?.revenueChangePct !== null && kpis?.revenueChangePct !== undefined ? (
                  <span
                    className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
                      kpis.revenueChangePct >= 0
                        ? 'text-[#16654E] dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {kpis.revenueChangePct >= 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    )}
                    {Math.abs(kpis.revenueChangePct)}% vs prev
                  </span>
                ) : (
                  <span className="text-[11px] text-[#B8924A] font-medium">
                    {data?.range.startDate} – {data?.range.endDate}
                  </span>
                )}
              </div>
            </div>

            {/* KPI 2: Occupancy Rate */}
            <div className="group bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7A74] dark:text-[#8AA99D]">
                    Occupancy Rate
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B251E] dark:text-white mt-2 tabular-nums">
                    {kpis?.occupancyRate ?? 0}%
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#FBF6EA] dark:bg-[#2A2213] border border-[#EBDAB5] dark:border-[#4B3C1F] flex items-center justify-center text-[#B8924A]">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
              <div className="space-y-2 pt-3 border-t border-[#F0EDE6] dark:border-[#163128]">
                <div className="w-full h-1.5 rounded-full bg-[#EFECE5] dark:bg-[#17332A] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#144537] to-[#C5A059] transition-all duration-500"
                    style={{ width: `${Math.min(100, kpis?.occupancyRate ?? 0)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-ink-muted">
                  <span>Real-time live occupancy</span>
                  <span className="font-semibold text-ink-primary tabular-nums">
                    {kpis?.occupiedRooms ?? 0} / {data?.hotelStatus.operationalRooms ?? 0} operational
                  </span>
                </div>
              </div>
            </div>

            {/* KPI 3: Available Rooms */}
            <div className="group bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7A74] dark:text-[#8AA99D]">
                    Available Rooms
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B251E] dark:text-white mt-2 tabular-nums">
                    {kpis?.availableRooms ?? 0}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#EEF5F2] dark:bg-[#13382C] border border-[#D4E6DF] dark:border-[#215242] flex items-center justify-center text-[#134738] dark:text-[#8DD3BC]">
                  <BedDouble className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pt-3 border-t border-[#F0EDE6] dark:border-[#163128]">
                <span className="text-ink-muted">Clean &amp; ready for arrival</span>
                <span className="font-semibold text-[#16654E] dark:text-emerald-400 tabular-nums">
                  {kpis?.totalRooms
                    ? Math.round(((kpis.availableRooms ?? 0) / kpis.totalRooms) * 100)
                    : 0}
                  % of {kpis?.totalRooms ?? 0}
                </span>
              </div>
            </div>

            {/* KPI 4: Occupied Rooms */}
            <div className="group bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7A74] dark:text-[#8AA99D]">
                    Occupied Rooms
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B251E] dark:text-white mt-2 tabular-nums">
                    {kpis?.occupiedRooms ?? 0}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#FBF6EA] dark:bg-[#2A2213] border border-[#EBDAB5] dark:border-[#4B3C1F] flex items-center justify-center text-[#B8924A]">
                  <KeyRound className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pt-3 border-t border-[#F0EDE6] dark:border-[#163128]">
                <span className="text-ink-muted">
                  {kpis?.dirtyRooms ?? 0} dirty · {kpis?.maintenanceRooms ?? 0} maintenance
                </span>
                <Link
                  href="/dashboard/front-desk"
                  className="text-[#144537] dark:text-[#8DD3BC] font-semibold hover:underline inline-flex items-center gap-1"
                >
                  Room Board <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {/* KPI 5: Pending Reservations */}
            <div className="group bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7A74] dark:text-[#8AA99D]">
                    Pending Reservations
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B251E] dark:text-white mt-2 tabular-nums">
                    {kpis?.pendingReservations ?? 0}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/50 flex items-center justify-center text-amber-700 dark:text-amber-300">
                  <CalendarClock className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pt-3 border-t border-[#F0EDE6] dark:border-[#163128]">
                <span className="text-ink-muted">
                  {kpis?.pendingPaymentCount ?? 0} awaiting payment · {kpis?.confirmedUpcomingCount ?? 0} confirmed
                </span>
                <Link
                  href="/dashboard/reservations"
                  className="text-[#144537] dark:text-[#8DD3BC] font-semibold hover:underline inline-flex items-center gap-1"
                >
                  Inspect <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {/* KPI 6: Today's Check-ins */}
            <div className="group bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7A74] dark:text-[#8AA99D]">
                    Today&rsquo;s Check-ins
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#0B251E] dark:text-white mt-2 tabular-nums">
                    {kpis?.todaysCheckIns ?? 0}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#EEF5F2] dark:bg-[#13382C] border border-[#D4E6DF] dark:border-[#215242] flex items-center justify-center text-[#134738] dark:text-[#8DD3BC]">
                  <DoorOpen className="w-5 h-5" />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pt-3 border-t border-[#F0EDE6] dark:border-[#163128]">
                <span className="text-ink-muted">
                  {kpis?.todaysCheckedInCount ?? 0} arrived · {kpis?.todaysDeparturesCount ?? 0} departures today
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B8924A]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Desk Active
                </span>
              </div>
            </div>
          </section>

          {/* 3. Revenue Performance & Occupancy Trends */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B8924A]">
                    Financial Performance
                  </div>
                  <h3 className="font-serif text-xl font-semibold text-[#0B251E] dark:text-white mt-0.5">
                    Revenue Performance
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-ink-muted">Daily Average</div>
                  <div className="font-serif text-base font-semibold text-[#144537] dark:text-[#8DD3BC] tabular-nums">
                    {formatNaira(avgDailyRevenue)}
                  </div>
                </div>
              </div>

              <RevenueAreaChart data={data?.revenueSeries ?? []} />
            </div>

            <div className="xl:col-span-5 bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B8924A]">
                    Utilization Analytics
                  </div>
                  <h3 className="font-serif text-xl font-semibold text-[#0B251E] dark:text-white mt-0.5">
                    Occupancy Trends
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-ink-muted">Period Avg</div>
                  <div className="font-serif text-base font-semibold text-[#B8924A] tabular-nums">
                    {avgPeriodOccupancy}%
                  </div>
                </div>
              </div>

              <OccupancyTrendChart data={data?.occupancySeries ?? []} />
            </div>
          </section>

          {/* 4. Booking Sources Breakdown & Room Status Distribution */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B8924A]">
                    Channel Attribution
                  </div>
                  <h3 className="font-serif text-xl font-semibold text-[#0B251E] dark:text-white mt-0.5">
                    Booking Sources Breakdown
                  </h3>
                </div>
                <span className="text-[11px] text-ink-muted">
                  {data?.range.days ?? 30}d window
                </span>
              </div>

              <BookingSourcesDonut sources={data?.bookingSources ?? []} />
            </div>

            <div className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B8924A]">
                    Housekeeping &amp; Desk Sync
                  </div>
                  <h3 className="font-serif text-xl font-semibold text-[#0B251E] dark:text-white mt-0.5">
                    Room Status Distribution
                  </h3>
                </div>
                <Link
                  href="/dashboard/branch"
                  className="text-xs font-semibold text-[#144537] dark:text-[#8DD3BC] hover:underline inline-flex items-center gap-1"
                >
                  Inventory <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <RoomStatusVisual
                data={
                  data?.roomDistribution ?? {
                    available: 0,
                    occupied: 0,
                    dirty: 0,
                    maintenance: 0,
                    total: 0,
                  }
                }
              />
            </div>
          </section>

          {/* 5. Today's Arrivals & Today's Departures */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Today's Arrivals */}
            <div className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] shadow-luxury overflow-hidden flex flex-col">
              <div className="px-6 py-5 border-b border-[#EFECE5] dark:border-[#17332A] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EEF5F2] dark:bg-[#13382C] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center">
                    <LogIn className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#0B251E] dark:text-white">
                      Today&rsquo;s Arrivals
                    </h3>
                    <p className="text-[11px] text-ink-muted">
                      {data?.todaysArrivals.length ?? 0} expected check-in
                      {(data?.todaysArrivals.length ?? 0) === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/dashboard/front-desk"
                  className="text-xs font-semibold text-[#144537] dark:text-[#8DD3BC] hover:underline"
                >
                  Front Desk &rarr;
                </Link>
              </div>

              <div className="divide-y divide-[#F2EFE8] dark:divide-[#163128] flex-1">
                {!data || data.todaysArrivals.length === 0 ? (
                  <div className="px-6 py-12 text-center text-xs text-ink-muted">
                    No guest arrivals scheduled for today.
                  </div>
                ) : (
                  data.todaysArrivals.map((b) => (
                    <div
                      key={b.id}
                      className="px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#FAF9F6] dark:hover:bg-[#102921] transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-ink-primary truncate">
                            {b.guestName}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F4F2EC] dark:bg-[#153128] text-ink-muted">
                            {b.bookingRef}
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-muted mt-0.5 truncate">
                          {b.categoryName} · {b.branchName} · {b.nights} night{b.nights > 1 ? 's' : ''}
                          {b.assignedRoomNumber ? ` · Rm ${b.assignedRoomNumber}` : ''}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0 space-y-1">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeStyle(
                            b.bookingStatus
                          )}`}
                        >
                          {formatStatusLabel(b.bookingStatus)}
                        </span>
                        <div className="text-[11px] font-semibold text-ink-primary tabular-nums">
                          {formatNaira(b.totalAmount)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Today's Departures */}
            <div className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] shadow-luxury overflow-hidden flex flex-col">
              <div className="px-6 py-5 border-b border-[#EFECE5] dark:border-[#17332A] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#FBF6EA] dark:bg-[#2A2213] text-[#B8924A] flex items-center justify-center">
                    <LogOutIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#0B251E] dark:text-white">
                      Today&rsquo;s Departures
                    </h3>
                    <p className="text-[11px] text-ink-muted">
                      {data?.todaysDepartures.length ?? 0} scheduled check-out
                      {(data?.todaysDepartures.length ?? 0) === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/dashboard/front-desk"
                  className="text-xs font-semibold text-[#144537] dark:text-[#8DD3BC] hover:underline"
                >
                  Process Out &rarr;
                </Link>
              </div>

              <div className="divide-y divide-[#F2EFE8] dark:divide-[#163128] flex-1">
                {!data || data.todaysDepartures.length === 0 ? (
                  <div className="px-6 py-12 text-center text-xs text-ink-muted">
                    No guest departures scheduled for today.
                  </div>
                ) : (
                  data.todaysDepartures.map((b) => (
                    <div
                      key={b.id}
                      className="px-6 py-4 flex items-center justify-between gap-3 hover:bg-[#FAF9F6] dark:hover:bg-[#102921] transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-ink-primary truncate">
                            {b.guestName}
                          </span>
                          {b.assignedRoomNumber && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0D3127] text-[#E5C98B]">
                              Room {b.assignedRoomNumber}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ink-muted mt-0.5 truncate">
                          {b.categoryName} · {b.branchName} · {b.bookingRef}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0 space-y-1">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeStyle(
                            b.bookingStatus
                          )}`}
                        >
                          {formatStatusLabel(b.bookingStatus)}
                        </span>
                        <div className="text-[11px] text-ink-muted">{b.paymentStatus}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* 6. Recent Reservations & Recent Payments */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Recent Reservations */}
            <div className="xl:col-span-7 bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] shadow-luxury overflow-hidden">
              <div className="px-6 py-5 border-b border-[#EFECE5] dark:border-[#17332A] flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B8924A]">
                    Live Ledger
                  </div>
                  <h3 className="font-serif text-lg font-semibold text-[#0B251E] dark:text-white mt-0.5">
                    Recent Reservations
                  </h3>
                </div>
                <Link
                  href="/dashboard/reservations"
                  className="text-xs font-semibold text-[#144537] dark:text-[#8DD3BC] hover:underline inline-flex items-center gap-1"
                >
                  All Reservations <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] dark:bg-[#0A1B16] text-[10px] uppercase tracking-[0.14em] text-[#6B7A74] dark:text-[#8AA99D] border-b border-[#EFECE5] dark:border-[#17332A]">
                    <tr>
                      <th className="px-5 py-3.5 font-semibold">Guest &amp; Ref</th>
                      <th className="px-4 py-3.5 font-semibold">Suite</th>
                      <th className="px-4 py-3.5 font-semibold">Stay</th>
                      <th className="px-4 py-3.5 font-semibold">Amount</th>
                      <th className="px-5 py-3.5 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EFE8] dark:divide-[#163128]">
                    {!data || data.recentReservations.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-ink-muted">
                          No reservations recorded in this date range.
                        </td>
                      </tr>
                    ) : (
                      data.recentReservations.map((r) => (
                        <tr
                          key={r.id}
                          className="hover:bg-[#FAF9F6] dark:hover:bg-[#102921] transition"
                        >
                          <td className="px-5 py-3.5">
                            <div className="font-semibold text-ink-primary">{r.guestName}</div>
                            <div className="font-mono text-[10px] text-ink-muted mt-0.5">
                              {r.bookingRef}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-medium text-ink-primary">{r.categoryName}</div>
                            <div className="text-[11px] text-ink-muted">{r.branchName}</div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-ink-muted">
                            <div>{r.checkInDate}</div>
                            <div className="text-[10px]">
                              {r.nights} night{r.nights > 1 ? 's' : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-ink-primary whitespace-nowrap tabular-nums">
                            {formatNaira(r.totalAmount)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeStyle(
                                r.bookingStatus
                              )}`}
                            >
                              {formatStatusLabel(r.bookingStatus)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Payments */}
            <div className="xl:col-span-5 bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] shadow-luxury overflow-hidden flex flex-col">
              <div className="px-6 py-5 border-b border-[#EFECE5] dark:border-[#17332A] flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B8924A]">
                    Settlements
                  </div>
                  <h3 className="font-serif text-lg font-semibold text-[#0B251E] dark:text-white mt-0.5">
                    Recent Payments
                  </h3>
                </div>
                <Link
                  href="/dashboard/accounts"
                  className="text-xs font-semibold text-[#144537] dark:text-[#8DD3BC] hover:underline inline-flex items-center gap-1"
                >
                  Full Ledger <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="divide-y divide-[#F2EFE8] dark:divide-[#163128] flex-1">
                {!data || data.recentPayments.length === 0 ? (
                  <div className="px-6 py-12 text-center text-xs text-ink-muted">
                    No verified payments in this date range.
                  </div>
                ) : (
                  data.recentPayments.map((p) => (
                    <div
                      key={p.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9F6] dark:hover:bg-[#102921] transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#F4F8F6] dark:bg-[#123026] border border-[#DCEAE4] dark:border-[#1E4B3C] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center flex-shrink-0">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-xs text-ink-primary truncate">
                            {p.guestName}
                          </div>
                          <div className="text-[10px] text-ink-muted flex items-center gap-1.5 mt-0.5">
                            <span className="font-semibold text-[#144537] dark:text-[#8DD3BC]">
                              {p.method.replace('_', ' ')}
                            </span>
                            <span>·</span>
                            <span className="font-mono truncate">{p.bookingRef}</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="font-semibold text-xs text-[#0B251E] dark:text-white tabular-nums">
                          {formatNaira(p.amount)}
                        </div>
                        <div className="text-[10px] text-ink-muted flex items-center justify-end gap-1 mt-0.5">
                          <Clock className="w-2.5 h-2.5" />
                          {p.verifiedAt
                            ? new Date(p.verifiedAt).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })
                            : p.status}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* 7. Multi-Property Executive Comparison (when multiple properties exist) */}
          {data && data.branches.length > 0 && (
            <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#0B251E] dark:text-white">
                      Portfolio Property Performance
                    </h3>
                    <p className="text-[11px] text-ink-muted">
                      Live occupancy and verified revenue across active branches
                    </p>
                  </div>
                </div>
                {isSuperAdmin && (
                  <Link
                    href="/dashboard/staff"
                    className="px-3.5 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition"
                  >
                    Branch Builder &amp; Staff
                  </Link>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.branches.map((b) => (
                  <div
                    key={b.id}
                    className="p-5 rounded-2xl border border-[#EAE7DF] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] space-y-3.5 hover:border-[#1B5A48]/50 transition"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-serif text-base font-semibold text-ink-primary">
                          {b.name}
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {b.state} · {b.departmentsCount} Active Departments
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-serif text-base font-semibold text-[#144537] dark:text-[#8DD3BC] tabular-nums">
                          {formatNaira(b.revenue)}
                        </div>
                        <div className="text-[11px] text-[#B8924A] font-semibold tabular-nums">
                          {b.occupancyRate}% Occupied
                        </div>
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-[#E9E6DE] dark:bg-[#17332A] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#134738] to-[#C5A059] transition-all duration-500"
                        style={{ width: `${Math.min(100, b.occupancyRate)}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted pt-1">
                      <span>
                        {b.availableRooms} Ready · {b.occupiedRooms} Occupied · {b.dirtyRooms} Dirty ·{' '}
                        {b.maintenanceRooms} Maint
                      </span>
                      {isSuperAdmin && (
                        <Link
                          href={`/dashboard/branch?branchId=${b.id}`}
                          className="font-semibold text-[#144537] dark:text-[#8DD3BC] hover:underline"
                        >
                          Manage &rarr;
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </DashboardShell>
  );
}
