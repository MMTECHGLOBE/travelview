'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  DepartmentKey,
  DEPARTMENT_KEYS,
  isCorporateRole,
  ROLE_LABELS,
  STAFF_ROLES,
  StaffProfile,
  StaffRole,
} from '@travelview/shared';
import {
  BedDouble,
  Building2,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  PlusCircle,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
  UserCheck,
  UserCog,
  UserPlus,
  UserX,
  Wallet,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { getStaffIdentity, getTimeGreeting } from '@/lib/staff-identity';
import {
  CorporateOverviewResponse,
  createBranch,
  deleteBranch,
  fetchCorporateOverview,
  fetchStaffList,
  inviteStaff,
  updateStaffRole,
  updateStaffStatus,
} from '@/lib/api';
import { formatNaira } from '@/lib/utils';

const CORPORATE_INVITABLE_ROLES: StaffRole[] = [...STAFF_ROLES];

const DEPARTMENT_LABELS: Record<DepartmentKey, string> = {
  admin: 'Branch Manager (Admin)',
  front_desk: 'Front Desk',
  procurement: 'Procurement (Store)',
  kitchen: 'Kitchen',
  food_and_beverage: 'Food & Beverages',
  housekeeping: 'Housekeeping (Laundry)',
  maintenance: 'Maintenance',
  accounts: 'Accounts / Finance',
  utilities: 'Utilities (Diesel & Electricity)',
};

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] dark:border-[#1E354B] bg-[#FAF9F6] dark:bg-[#0B1B29] text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] focus:ring-2 focus:ring-[#1B5A48]/20 transition';

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

function isoDateOffset(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export default function CorporateDashboardPage() {
  const { staffProfile } = useAuth();
  const { settings } = useSiteSettings();
  const isSuperAdmin = staffProfile?.role === 'super_admin';

  const [overview, setOverview] = useState<CorporateOverviewResponse | null>(null);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Branch Builder Wizard
  const [branchName, setBranchName] = useState('');
  const [branchSlug, setBranchSlug] = useState('');
  const [branchState, setBranchState] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchEmail, setBranchEmail] = useState('');
  const [selectedDepts, setSelectedDepts] = useState<DepartmentKey[]>([
    'admin',
    'front_desk',
    'housekeeping',
    'kitchen',
    'accounts',
  ]);
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [branchToDelete, setBranchToDelete] = useState<{ id: string; name: string } | null>(null);
  const [deletingBranchId, setDeletingBranchId] = useState<string | null>(null);

  // Staff Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>('branch_manager');
  const [inviteBranchId, setInviteBranchId] = useState('');
  const [inviting, setInviting] = useState(false);
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'today') {
      const today = isoDateOffset(0);
      setStartDate(today);
      setEndDate(today);
    } else if (preset === '7d') {
      setStartDate(isoDateOffset(-6));
      setEndDate(isoDateOffset(0));
    } else if (preset === '30d') {
      setStartDate(isoDateOffset(-29));
      setEndDate(isoDateOffset(0));
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, staffList] = await Promise.all([
        fetchCorporateOverview({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        fetchStaffList(),
      ]);
      setOverview(ov);
      setStaff(staffList);
      if (!inviteBranchId && ov.branches.length > 0) {
        setInviteBranchId(ov.branches[0].id);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not load overview right now. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, inviteBranchId]);

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  const toggleDept = (key: DepartmentKey) => {
    setSelectedDepts((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setCreatingBranch(true);
    setFeedback(null);
    try {
      const created = await createBranch({
        name: branchName,
        slug: branchSlug.trim().toLowerCase(),
        state: branchState,
        address: branchAddress,
        phone: branchPhone,
        email: branchEmail,
        galleryImages: [],
        policies: {
          checkInTime: '14:00',
          checkOutTime: '12:00',
          allowPayAtHotel: true,
          freeCancellationHours: 24,
        },
        isActive: true,
        departments: selectedDepts.map((k) => ({
          name: DEPARTMENT_LABELS[k],
          departmentKey: k,
          isActive: true,
        })),
      });
      setFeedback({
        type: 'ok',
        text: `New branch "${created.name}" has been created and is now live.`,
      });
      setBranchName('');
      setBranchSlug('');
      setBranchState('');
      setBranchAddress('');
      setBranchPhone('');
      setBranchEmail('');
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create branch.',
      });
    } finally {
      setCreatingBranch(false);
    }
  };

  const handleDeleteBranch = async () => {
    if (!isSuperAdmin || !branchToDelete) return;
    setDeletingBranchId(branchToDelete.id);
    setFeedback(null);
    try {
      await deleteBranch(branchToDelete.id);
      if (inviteBranchId === branchToDelete.id) {
        const remaining = (overview?.branches ?? []).filter((b) => b.id !== branchToDelete.id);
        setInviteBranchId(remaining[0]?.id || '');
      }
      setFeedback({
        type: 'ok',
        text: `Branch "${branchToDelete.name}" has been deleted.`,
      });
      setBranchToDelete(null);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete branch. Please try again.',
      });
    } finally {
      setDeletingBranchId(null);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setInviting(true);
    setFeedback(null);
    setLastInviteUrl(null);
    setCopiedInvite(false);
    try {
      const isCorp = inviteRole === 'super_admin' || inviteRole === 'corporate_viewer';
      const result = await inviteStaff({
        email: inviteEmail,
        fullName: inviteName,
        role: inviteRole,
        branchId: isCorp ? null : inviteBranchId || null,
      });
      if (result.inviteUrl) {
        setLastInviteUrl(result.inviteUrl);
      }
      setFeedback({
        type: 'ok',
        text: result.invitationSent
          ? `Activation email sent to ${result.staffProfile.email}. You can also copy the link below.`
          : `Account created for ${result.staffProfile.email}, but email delivery did not send (check RESEND_API_KEY / verified sender in Coolify). Copy and share the activation link below.`,
      });
      setInviteEmail('');
      setInviteName('');
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to invite staff.',
      });
    } finally {
      setInviting(false);
    }
  };

  const handleToggleStatus = async (member: StaffProfile) => {
    if (!isSuperAdmin) return;
    try {
      await updateStaffStatus(member.id, !member.isActive);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Status update failed.',
      });
    }
  };

  const handleRoleChange = async (
    member: StaffProfile,
    nextRole: StaffRole,
    nextBranchId?: string | null
  ) => {
    if (!isSuperAdmin) return;
    const resolvedBranchId = isCorporateRole(nextRole)
      ? null
      : nextBranchId ?? member.branchId ?? overview?.branches[0]?.id ?? null;

    if (!isCorporateRole(nextRole) && !resolvedBranchId) {
      setFeedback({
        type: 'err',
        text: 'Please add a branch first before assigning a branch role.',
      });
      return;
    }

    try {
      await updateStaffRole(member.id, { role: nextRole, branchId: resolvedBranchId });
      setFeedback({
        type: 'ok',
        text: `Updated ${member.fullName} to ${ROLE_LABELS[nextRole]}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Role update failed.',
      });
    }
  };

  const maxRevenue = Math.max(1, ...(overview?.branches.map((b) => b.revenue) ?? [1]));
  const identity = useMemo(() => getStaffIdentity(staffProfile), [staffProfile]);

  return (
    <DashboardShell
      title="MBG CORPORATE GROUP HQ"
      allowedRoles={['super_admin', 'corporate_viewer']}
      hideWelcomeBanner
    >
      {/* Executive Welcome & Date Filter Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#08211A] via-[#0D3127] to-[#144537] text-white p-6 sm:p-8 shadow-luxury border border-[#1E5947]/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#C5A059]/12 blur-3xl"
        />
        <div className="relative flex flex-col xl:flex-row xl:items-end justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#C5A059]/35 text-[11px] font-medium tracking-wide text-[#E5C98B]">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Operations · {overview?.summary.totalBranches ?? 0} Active Properties
              </span>
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-semibold tracking-wider text-white">
                {identity.badgeLabel}
              </span>
            </div>

            <h2 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-white">
              {getTimeGreeting()}, {identity.displayName}
            </h2>
            <p className="text-xs sm:text-sm text-[#B8D2C8]">
              {identity.titleLabel} · {settings.websiteName}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
            <div className="inline-flex items-center p-1 rounded-xl bg-black/25 border border-white/10">
              {(
                [
                  { id: 'all', label: 'All Time' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                  { id: 'custom', label: 'Custom' },
                ] as Array<{ id: DatePreset; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => applyPreset(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${datePreset === tab.id
                      ? 'bg-white text-[#0B2B22] shadow-sm'
                      : 'text-white/75 hover:text-white'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {datePreset === 'custom' && (
              <div className="flex items-center gap-2 bg-black/20 px-3 py-1.5 rounded-xl border border-white/15 text-xs">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-transparent text-white focus:outline-none [color-scheme:dark]"
                />
                <span className="text-white/50">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-transparent text-white focus:outline-none [color-scheme:dark]"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {!isSuperAdmin && (
        <div className="p-4 rounded-2xl bg-[#FBF7EE] dark:bg-[#231D14] border border-[#E6D4AE] dark:border-[#4B3C1F] text-ink-primary text-xs flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#B8924A] flex-shrink-0" />
          <span>
            You have <strong>view-only access</strong>. Adding branches and managing staff are turned off for your account.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-medium border flex flex-wrap items-center justify-between gap-3 ${feedback.type === 'ok'
              ? 'bg-[#E9F3EF] border-[#CBE2D9] text-[#134738] dark:bg-[#113036] dark:border-[#1E4D3E] dark:text-[#A4D4C3]'
              : 'bg-red-50 border-red-200 text-red-700'
            }`}
        >
          <span>{feedback.text}</span>
          {feedback.type === 'ok' && lastInviteUrl && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(lastInviteUrl);
                setCopiedInvite(true);
                setTimeout(() => setCopiedInvite(false), 2500);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D3127] text-white text-[11px] font-semibold hover:bg-[#144537] transition"
            >
              {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedInvite ? 'Copied Link!' : 'Copy Invite Link'}</span>
            </button>
          )}
        </div>
      )}

      {/* Global Executive KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Total Money Received
              </div>
              <div className="font-serif text-2xl sm:text-[26px] font-semibold text-ink-primary mt-1.5 tabular-nums">
                {formatNaira(overview?.summary.totalRevenue ?? 0)}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] border border-[#D4E6DF] dark:border-[#1E4D3E] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center flex-shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-ink-muted pt-2.5 border-t border-surface-border/60">
            {startDate && endDate ? `${startDate} to ${endDate}` : 'All confirmed payments'}
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Open Branches
              </div>
              <div className="font-serif text-2xl sm:text-[26px] font-semibold text-ink-primary mt-1.5 tabular-nums">
                {overview?.summary.totalBranches ?? 0}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#FBF6EA] dark:bg-[#231D14] border border-[#EBDAB5] dark:border-[#4B3C1F] text-[#B8924A] flex items-center justify-center flex-shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-ink-muted pt-2.5 border-t border-surface-border/60">
            Active hotel locations
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Rooms in Use
              </div>
              <div className="font-serif text-2xl sm:text-[26px] font-semibold text-ink-primary mt-1.5 tabular-nums">
                {overview?.summary.totalOccupied ?? 0} / {overview?.summary.totalRooms ?? 0}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] border border-[#D4E6DF] dark:border-[#1E4D3E] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center flex-shrink-0">
              <BedDouble className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[11px] text-ink-muted pt-2.5 border-t border-surface-border/60">
            Rooms with guests right now
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury hover:shadow-luxury-hover hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Average Rooms Filled
              </div>
              <div className="font-serif text-2xl sm:text-[26px] font-semibold text-ink-primary mt-1.5 tabular-nums">
                {overview?.summary.avgOccupancy ?? 0}%
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#FBF6EA] dark:bg-[#231D14] border border-[#EBDAB5] dark:border-[#4B3C1F] text-[#B8924A] flex items-center justify-center flex-shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full bg-surface-border overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#134738] to-[#C5A059] transition-all duration-500"
              style={{ width: `${Math.min(100, overview?.summary.avgOccupancy ?? 0)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Branch Comparison & Super Admin Branch Switcher */}
      <section className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-surface-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Branch Revenue and Comparison
              </h2>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B5A48]" /> Loading branch figures...
          </div>
        ) : (
          <div className="space-y-4">
            {overview?.branches.map((b) => {
              const barPct = Math.max(4, Math.round((b.revenue / maxRevenue) * 100));
              return (
                <div
                  key={b.id}
                  className="p-5 rounded-2xl border border-surface-border bg-surface-canvas/70 hover:border-[#1B5A48]/45 transition space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="font-serif text-base font-semibold text-ink-primary">
                        {b.name}{' '}
                        <span className="font-sans text-xs font-normal text-ink-muted">
                          ({b.state})
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-[#E9F3EF] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] font-semibold">
                          {b.availableRooms} Clean
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#F8F2E4] dark:bg-[#231D14] text-[#8E6A26] dark:text-[#E5C98B] font-semibold">
                          {b.occupiedRooms} Occupied
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-medium">
                          {b.dirtyRooms} Needs Cleaning
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                          {b.maintenanceRooms} Under Repair
                        </span>
                        <span className="text-ink-muted ml-1">· {b.departmentsCount} Departments</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="font-serif text-lg font-semibold text-[#144537] dark:text-[#8DD3BC] tabular-nums">
                          {formatNaira(b.revenue)}
                        </div>
                        <div className="text-[11px] font-semibold text-[#B8924A] tabular-nums">
                          {b.occupancyRate}% Full
                        </div>
                      </div>
                      {isSuperAdmin && (
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/dashboard/branch?branchId=${b.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition shadow-sm"
                          >
                            Manage Branch <ExternalLink className="w-3.5 h-3.5 text-[#E5C98B]" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setBranchToDelete({ id: b.id, name: b.name })}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-600 hover:text-white hover:border-red-600 transition"
                            title={`Delete ${b.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-border overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#134738] to-[#C5A059] rounded-full transition-all duration-500"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Super Admin Branch Builder Wizard */}
      {isSuperAdmin && (
        <section className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-5">
          <div className="flex items-center gap-3 border-b border-surface-border pb-4">
            <div className="w-9 h-9 rounded-xl bg-[#FBF6EA] dark:bg-[#231D14] text-[#B8924A] flex items-center justify-center">
              <PlusCircle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Add a New Branch
              </h2>
              <p className="text-[11px] text-ink-muted">
                Set up a new hotel location and pick the departments it has
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateBranch} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => {
                  setBranchName(e.target.value);
                  if (!branchSlug) {
                    setBranchSlug(
                      e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
                    );
                  }
                }}
                placeholder="Branch Name (e.g. Bauchi Branch)"
                className={INPUT_CLASS}
              />
              <input
                type="text"
                required
                value={branchSlug}
                onChange={(e) => setBranchSlug(e.target.value)}
                placeholder="Short Web Name (e.g. bauchi)"
                className={`${INPUT_CLASS} font-mono`}
              />
              <input
                type="text"
                required
                value={branchState}
                onChange={(e) => setBranchState(e.target.value)}
                placeholder="State (e.g. Bauchi State)"
                className={INPUT_CLASS}
              />
              <input
                type="text"
                required
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                placeholder="Full Street Address"
                className={INPUT_CLASS}
              />
              <input
                type="tel"
                required
                value={branchPhone}
                onChange={(e) => setBranchPhone(e.target.value)}
                placeholder="Front Desk Phone (+234...)"
                className={INPUT_CLASS}
              />
              <input
                type="email"
                required
                value={branchEmail}
                onChange={(e) => setBranchEmail(e.target.value)}
                placeholder="Branch Email"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Departments at This Branch
              </div>
              <div className="flex flex-wrap gap-2">
                {DEPARTMENT_KEYS.map((key) => {
                  const active = selectedDepts.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleDept(key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${active
                          ? 'bg-[#0D3127] text-white border-[#0D3127] shadow-xs'
                          : 'bg-surface-canvas text-ink-muted border-surface-border hover:border-[#1B5A48] hover:text-ink-primary'
                        }`}
                    >
                      {DEPARTMENT_LABELS[key]}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingBranch}
              className="px-5 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition shadow-sm"
            >
              {creatingBranch ? 'Adding Branch...' : 'Add Branch'}
            </button>
          </form>

          {(overview?.branches ?? []).length > 0 && (
            <div className="pt-4 border-t border-surface-border space-y-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Existing Branches
              </div>
              <div className="flex flex-wrap gap-2.5">
                {overview?.branches.map((b) => (
                  <div
                    key={b.id}
                    className="inline-flex items-center gap-2.5 pl-3.5 pr-2 py-1.5 rounded-xl border border-surface-border bg-surface-canvas text-xs"
                  >
                    <span className="font-semibold text-ink-primary">
                      {b.name}{' '}
                      <span className="font-normal text-ink-muted">({b.state})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setBranchToDelete({ id: b.id, name: b.name })}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 text-red-700 hover:bg-red-600 hover:text-white text-[11px] font-semibold transition"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Delete Branch Confirmation Modal */}
      {branchToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!deletingBranchId) setBranchToDelete(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface-card border border-surface-border p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-serif text-lg font-semibold text-ink-primary">
                  Delete {branchToDelete.name}?
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  This will permanently remove <strong>{branchToDelete.name}</strong> along with
                  its rooms, room types, and booking records. This cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={Boolean(deletingBranchId)}
                onClick={() => setBranchToDelete(null)}
                className="px-4 py-2 rounded-xl border border-surface-border text-xs font-semibold text-ink-primary hover:bg-surface-canvas transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingBranchId)}
                onClick={handleDeleteBranch}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 transition"
              >
                {deletingBranchId ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" /> Yes, Delete Branch
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin Staff Invite */}
      {isSuperAdmin && (
        <section className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-5">
          <div className="flex items-center gap-3 border-b border-surface-border pb-4">
            <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Add New Staff
              </h2>
              <p className="text-[11px] text-ink-muted">
                Invite branch managers, front desk, housekeeping, accounts, and kitchen staff
              </p>
            </div>
          </div>

          <form onSubmit={handleInvite} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Full Name"
              className={INPUT_CLASS}
            />
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Work Email"
              className={INPUT_CLASS}
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as StaffRole)}
              className={INPUT_CLASS}
            >
              {CORPORATE_INVITABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <select
              value={inviteBranchId}
              disabled={inviteRole === 'super_admin' || inviteRole === 'corporate_viewer'}
              onChange={(e) => setInviteBranchId(e.target.value)}
              className={`${INPUT_CLASS} disabled:opacity-60`}
            >
              {inviteRole === 'super_admin' || inviteRole === 'corporate_viewer' ? (
                <option value="">Head Office</option>
              ) : (
                overview?.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))
              )}
            </select>
            <button
              type="submit"
              disabled={inviting}
              className="px-4 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition shadow-sm"
            >
              {inviting ? 'Inviting...' : 'Send Invite'}
            </button>
          </form>
        </section>
      )}

      {/* Global Staff Directory */}
      <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <UserCog className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              All Staff Members
            </h2>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Search name, email, or branch..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-surface-canvas border border-surface-border text-xs text-ink-primary placeholder:text-ink-muted/70 focus:outline-none focus:border-[#1B5A48]"
              />
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-canvas border border-surface-border text-[11px] font-semibold text-ink-muted">
              {staff.filter((m) => {
                if (!staffSearch.trim()) return true;
                const q = staffSearch.toLowerCase();
                return (
                  m.fullName.toLowerCase().includes(q) ||
                  m.email.toLowerCase().includes(q) ||
                  ROLE_LABELS[m.role].toLowerCase().includes(q) ||
                  (m.branch?.name || 'Head Office').toLowerCase().includes(q)
                );
              }).length}{' '}
              Staff
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px] tracking-[0.12em]">
              <tr>
                <th className="px-6 py-3.5">Staff</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Branch</th>
                <th className="px-5 py-3.5">Status</th>
                {isSuperAdmin && <th className="px-6 py-3.5 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {staff
                .filter((m) => {
                  if (!staffSearch.trim()) return true;
                  const q = staffSearch.toLowerCase();
                  return (
                    m.fullName.toLowerCase().includes(q) ||
                    m.email.toLowerCase().includes(q) ||
                    ROLE_LABELS[m.role].toLowerCase().includes(q) ||
                    (m.branch?.name || 'Head Office').toLowerCase().includes(q)
                  );
                })
                .map((m) => (
                <tr key={m.id} className="hover:bg-surface-canvas/60 transition">
                  <td className="px-6 py-3.5">
                    <div className="font-semibold text-ink-primary">{m.fullName}</div>
                    <div className="text-[11px] text-ink-muted">{m.email}</div>
                  </td>
                  <td className="px-5 py-3.5 font-medium text-ink-primary">
                    {isSuperAdmin && m.id !== staffProfile?.id ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m, e.target.value as StaffRole)}
                        className="px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-[#1B5A48]"
                      >
                        {STAFF_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      ROLE_LABELS[m.role]
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-ink-muted">
                    {isSuperAdmin && m.id !== staffProfile?.id && !isCorporateRole(m.role) ? (
                      <select
                        value={m.branchId || ''}
                        onChange={(e) => handleRoleChange(m, m.role, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-[#1B5A48]"
                      >
                        {overview?.branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      m.branch?.name || 'Head Office'
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${m.isActive
                          ? 'bg-[#E9F3EF] text-[#134738] border-[#CBE2D9] dark:bg-[#113036] dark:text-[#8DD3BC] dark:border-[#1E4D3E]'
                          : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                    >
                      {m.isActive ? 'ACTIVE' : 'DISABLED'}
                    </span>
                  </td>
                  {isSuperAdmin && (
                    <td className="px-6 py-3.5 text-right">
                      {m.id !== staffProfile?.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(m)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${m.isActive
                              ? 'bg-red-50 text-red-700 hover:bg-red-100'
                              : 'bg-[#E9F3EF] text-[#134738] hover:bg-[#0D3127] hover:text-white'
                            }`}
                        >
                          {m.isActive ? (
                            <>
                              <UserX className="w-3.5 h-3.5" /> Disable
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5" /> Enable
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </DashboardShell>
  );
}
