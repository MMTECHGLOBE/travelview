'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  DepartmentKey,
  DEPARTMENT_KEYS,
  isCorporateRole,
  ROLE_LABELS,
  STAFF_ROLES,
  StaffProfile,
  StaffRole,
} from '@citystar/shared';
import { ExternalLink, Loader2 } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import {
  CorporateOverviewResponse,
  createBranch,
  fetchCorporateOverview,
  fetchStaffList,
  inviteStaff,
  updateStaffRole,
  updateStaffStatus,
} from '@/lib/api';
import { formatNaira } from '@/lib/utils';

const CORPORATE_INVITABLE_ROLES: StaffRole[] = [...STAFF_ROLES];

const DEPARTMENT_LABELS: Record<DepartmentKey, string> = {
  admin: 'Branch Manager',
  front_desk: 'Front Desk',
  procurement: 'Procurement',
  kitchen: 'Kitchen',
  food_and_beverage: 'Food & Beverages',
  housekeeping: 'Housekeeping',
  maintenance: 'Maintenance',
  accounts: 'Accounts',
};

const INPUT_CLASS =
  'w-full h-9 px-3 rounded-md border border-surface-border bg-surface-card text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-1 focus:ring-brand-action transition-colors duration-150 ease-out';

const LABEL_CLASS = 'block text-xs font-medium text-ink-primary';

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

function isoDateOffset(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export default function CorporateDashboardPage() {
  const { staffProfile } = useAuth();
  const isSuperAdmin = staffProfile?.role === 'super_admin';

  const [overview, setOverview] = useState<CorporateOverviewResponse | null>(null);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create a Branch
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

  // Employ a Staff
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>('branch_manager');
  const [inviteBranchId, setInviteBranchId] = useState('');
  const [inviting, setInviting] = useState(false);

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
        text: err instanceof Error ? err.message : 'Failed to load corporate overview.',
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
        text: `Branch "${created.name}" created at /branches/${created.slug}.`,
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

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setInviting(true);
    setFeedback(null);
    try {
      const isCorp = inviteRole === 'super_admin' || inviteRole === 'corporate_viewer';
      const result = await inviteStaff({
        email: inviteEmail,
        fullName: inviteName,
        role: inviteRole,
        branchId: isCorp ? null : inviteBranchId || null,
      });
      setFeedback({
        type: 'ok',
        text: result.invitationSent
          ? `Invitation sent to ${result.staffProfile.email}.`
          : `Staff account created for ${result.staffProfile.email}. Invite link: ${result.inviteUrl || ''}`,
      });
      setInviteEmail('');
      setInviteName('');
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to employ staff member.',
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
        text: 'Create a branch first before assigning an operational role.',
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

  return (
    <DashboardShell
      title="Corporate HQ"
      subtitle="Revenue, occupancy, branches, and staff accounts"
      allowedRoles={['super_admin', 'corporate_viewer']}
    >
      {!isSuperAdmin && (
        <div className="p-3.5 rounded-md bg-surface-card border border-surface-border text-ink-muted text-xs">
          Signed in with read-only access. Branch creation and staff edits are disabled.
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

      {/* Reporting Period Controls + Key Figures */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold tracking-tight text-ink-primary">
            Overview
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-surface-border bg-surface-card p-0.5">
              {(
                [
                  { id: 'all', label: 'All time' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7 days' },
                  { id: '30d', label: '30 days' },
                  { id: 'custom', label: 'Custom' },
                ] as Array<{ id: DatePreset; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => applyPreset(tab.id)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors duration-150 ease-out ${
                    datePreset === tab.id
                      ? 'bg-brand-action text-ink-inverse'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {datePreset === 'custom' && (
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-8 px-2.5 rounded-md border border-surface-border bg-surface-card text-ink-primary focus:outline-none focus:border-brand-action"
                />
                <span className="text-ink-muted">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-8 px-2.5 rounded-md border border-surface-border bg-surface-card text-ink-primary focus:outline-none focus:border-brand-action"
                />
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-1">
            <div className="text-xs text-ink-muted">Total verified revenue</div>
            <div className="text-2xl font-semibold tracking-tight text-ink-primary tabular-nums">
              {formatNaira(overview?.summary.totalRevenue ?? 0)}
            </div>
          </div>

          <div className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-1">
            <div className="text-xs text-ink-muted">Active branches</div>
            <div className="text-2xl font-semibold tracking-tight text-ink-primary tabular-nums">
              {overview?.summary.totalBranches ?? 0}
            </div>
          </div>

          <div className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-1">
            <div className="text-xs text-ink-muted">Occupied rooms</div>
            <div className="text-2xl font-semibold tracking-tight text-ink-primary tabular-nums">
              {overview?.summary.totalOccupied ?? 0}{' '}
              <span className="text-sm font-normal text-ink-muted">
                / {overview?.summary.totalRooms ?? 0}
              </span>
            </div>
          </div>

          <div className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-1">
            <div className="text-xs text-ink-muted">Average occupancy</div>
            <div className="text-2xl font-semibold tracking-tight text-ink-primary tabular-nums">
              {overview?.summary.avgOccupancy ?? 0}%
            </div>
          </div>
        </div>
      </section>

      {/* Branch Revenue and Occupancy */}
      <section className="bg-surface-card rounded-lg border border-surface-border overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
              Branch revenue and occupancy
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Room availability and verified revenue by property
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-brand-action" /> Loading branches...
          </div>
        ) : (
          <div className="divide-y divide-surface-border">
            {overview?.branches.map((b) => {
              const barPct = Math.max(2, Math.round((b.revenue / maxRevenue) * 100));
              return (
                <div key={b.id} className="p-5 sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink-primary">{b.name}</span>
                        <span className="text-xs text-ink-muted">{b.state}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          {b.availableRooms} available
                        </span>
                        <span className="text-ink-primary font-medium">
                          {b.occupiedRooms} occupied
                        </span>
                        <span className="text-amber-700 dark:text-amber-400">
                          {b.dirtyRooms} needs cleaning
                        </span>
                        <span className="text-red-700 dark:text-red-400">
                          {b.maintenanceRooms} maintenance
                        </span>
                        <span className="text-ink-muted">{b.departmentsCount} departments</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-5">
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-semibold text-ink-primary">
                          {formatNaira(b.revenue)}
                        </div>
                        <div className="text-xs text-ink-muted">
                          {b.occupancyRate}% occupancy
                        </div>
                      </div>
                      {isSuperAdmin && (
                        <Link
                          href={`/dashboard/branch?branchId=${b.id}`}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-surface-border bg-surface-card text-xs font-medium text-ink-primary hover:bg-surface-canvas transition-colors duration-150 ease-out"
                        >
                          Manage <ExternalLink className="w-3.5 h-3.5 text-ink-muted" />
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-surface-canvas overflow-hidden">
                    <div
                      className="h-full bg-brand-action rounded-full transition-all duration-150 ease-out"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create a Branch */}
      {isSuperAdmin && (
        <section className="bg-surface-card rounded-lg border border-surface-border p-6 space-y-5">
          <div className="border-b border-surface-border pb-3">
            <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
              Create a branch
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Add a new hotel property and select its active departments
            </p>
          </div>

          <form onSubmit={handleCreateBranch} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Branch name</label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => {
                    setBranchName(e.target.value);
                    if (!branchSlug) {
                      setBranchSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/^-|-$/g, '')
                      );
                    }
                  }}
                  placeholder="Bauchi Branch"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>URL slug</label>
                <input
                  type="text"
                  required
                  value={branchSlug}
                  onChange={(e) => setBranchSlug(e.target.value)}
                  placeholder="bauchi"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>State</label>
                <input
                  type="text"
                  required
                  value={branchState}
                  onChange={(e) => setBranchState(e.target.value)}
                  placeholder="Bauchi State"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Address</label>
                <input
                  type="text"
                  required
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  placeholder="Street address"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Phone number</label>
                <input
                  type="tel"
                  required
                  value={branchPhone}
                  onChange={(e) => setBranchPhone(e.target.value)}
                  placeholder="+234 800 000 0000"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Email</label>
                <input
                  type="email"
                  required
                  value={branchEmail}
                  onChange={(e) => setBranchEmail(e.target.value)}
                  placeholder="branch@travelviewhotel.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className={LABEL_CLASS}>Departments</div>
              <div className="flex flex-wrap gap-2">
                {DEPARTMENT_KEYS.map((key) => {
                  const active = selectedDepts.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleDept(key)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 ease-out ${
                        active
                          ? 'bg-brand-action text-ink-inverse border-brand-action'
                          : 'bg-surface-card text-ink-muted border-surface-border hover:text-ink-primary hover:bg-surface-canvas'
                      }`}
                    >
                      {DEPARTMENT_LABELS[key]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={creatingBranch}
                className="h-9 px-4 rounded-md bg-brand-action text-ink-inverse text-xs font-medium hover:bg-brand-action-hover disabled:opacity-50 transition-colors duration-150 ease-out"
              >
                {creatingBranch ? 'Creating branch...' : 'Create branch'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Employ a Staff */}
      {isSuperAdmin && (
        <section className="bg-surface-card rounded-lg border border-surface-border p-6 space-y-5">
          <div className="border-b border-surface-border pb-3">
            <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
              Employ a staff
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Send an email invitation and assign role and branch access
            </p>
          </div>

          <form onSubmit={handleInvite} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Full name</label>
              <input
                type="text"
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Full name"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Work email</label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="name@travelviewhotel.com"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Role</label>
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
            </div>

            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Branch</label>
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
            </div>

            <button
              type="submit"
              disabled={inviting}
              className="h-9 px-4 rounded-md bg-brand-action text-ink-inverse text-xs font-medium hover:bg-brand-action-hover disabled:opacity-50 transition-colors duration-150 ease-out"
            >
              {inviting ? 'Sending...' : 'Send invite'}
            </button>
          </form>
        </section>
      )}

      {/* Staff Details */}
      <section className="bg-surface-card rounded-lg border border-surface-border overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
              Staff details
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Active and revoked staff accounts across all branches
            </p>
          </div>
          <span className="text-xs text-ink-muted tabular-nums">{staff.length} staff</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-canvas text-ink-muted border-b border-surface-border">
              <tr>
                <th className="px-6 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Branch</th>
                <th className="px-5 py-3 font-medium">Status</th>
                {isSuperAdmin && <th className="px-6 py-3 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {staff.map((m) => (
                <tr key={m.id} className="hover:bg-surface-canvas/60 transition-colors duration-150 ease-out">
                  <td className="px-6 py-3.5">
                    <div className="font-medium text-ink-primary">{m.fullName}</div>
                    <div className="text-ink-muted">{m.email}</div>
                  </td>
                  <td className="px-5 py-3.5 text-ink-primary">
                    {isSuperAdmin && m.id !== staffProfile?.id ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m, e.target.value as StaffRole)}
                        className="h-8 px-2.5 rounded-md border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-brand-action"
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
                        className="h-8 px-2.5 rounded-md border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:border-brand-action"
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
                      className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                        m.isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900'
                          : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900'
                      }`}
                    >
                      {m.isActive ? 'Active' : 'Revoked'}
                    </span>
                  </td>
                  {isSuperAdmin && (
                    <td className="px-6 py-3.5 text-right">
                      {m.id !== staffProfile?.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(m)}
                          className={`h-7 px-2.5 rounded-md text-xs font-medium border transition-colors duration-150 ease-out ${
                            m.isActive
                              ? 'border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                              : 'border-surface-border text-ink-primary hover:bg-surface-canvas'
                          }`}
                        >
                          {m.isActive ? 'Revoke' : 'Activate'}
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
