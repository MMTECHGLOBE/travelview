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
import {
  Building2,
  ExternalLink,
  Loader2,
  PlusCircle,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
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
  admin: 'Branch Manager (Admin)',
  front_desk: 'Front Desk',
  procurement: 'Procurement (Store)',
  kitchen: 'Kitchen',
  food_and_beverage: 'Food & Beverages',
  housekeeping: 'Housekeeping (Laundry)',
  maintenance: 'Maintenance',
  accounts: 'Accounts / Finance',
};

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-card text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition';

export default function CorporateDashboardPage() {
  const { staffProfile } = useAuth();
  const isSuperAdmin = staffProfile?.role === 'super_admin';

  const [overview, setOverview] = useState<CorporateOverviewResponse | null>(null);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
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

  // Staff Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>('branch_manager');
  const [inviteBranchId, setInviteBranchId] = useState('');
  const [inviting, setInviting] = useState(false);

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
      setFeedback({ type: 'ok', text: `Branch "${created.name}" created dynamically at /branches/${created.slug}.` });
      setBranchName('');
      setBranchSlug('');
      setBranchState('');
      setBranchAddress('');
      setBranchPhone('');
      setBranchEmail('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create branch.' });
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
          ? `Invitation email sent to ${result.staffProfile.email}.`
          : `Staff access provisioned for ${result.staffProfile.email}. Share this invite link: ${result.inviteUrl || ''}`,
      });
      setInviteEmail('');
      setInviteName('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to invite staff.' });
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
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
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
      setFeedback({ type: 'err', text: 'Create a branch first before assigning an operational role.' });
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
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Role update failed.' });
    }
  };

  const maxRevenue = Math.max(1, ...(overview?.branches.map((b) => b.revenue) ?? [1]));

  return (
    <DashboardShell
      title="Corporate HQ Control Center"
      subtitle="Abuja Headquarters • Multi-Branch Revenue, Branch Builder & Staff RBAC"
      allowedRoles={['super_admin', 'corporate_viewer']}
    >
      {!isSuperAdmin && (
        <div className="p-3.5 rounded-xl bg-brand-gold-subtle border border-brand-gold/40 text-ink-primary text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-brand-gold flex-shrink-0" />
          <span>
            Signed in as <strong>Corporate Viewer (Read-Only)</strong>. Branch Builder, Staff Invites,
            and Branch Impersonation are hidden.
          </span>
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

      {/* Date Filter + Global KPIs */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-ink-primary">
            <TrendingUp className="w-4 h-4 text-brand-action" /> Organization Performance
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-surface-border bg-surface-card text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
            />
            <span className="text-ink-muted">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-surface-border bg-surface-card text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Verified Revenue', value: formatNaira(overview?.summary.totalRevenue ?? 0) },
            { label: 'Active Branches', value: String(overview?.summary.totalBranches ?? 0) },
            {
              label: 'Occupied / Total Rooms',
              value: `${overview?.summary.totalOccupied ?? 0} / ${overview?.summary.totalRooms ?? 0}`,
            },
            { label: 'Average Occupancy', value: `${overview?.summary.avgOccupancy ?? 0}%` },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-surface-card rounded-2xl border border-surface-border p-4 shadow-sm">
              <div className="text-[11px] font-semibold text-ink-muted">{kpi.label}</div>
              <div className="text-xl sm:text-2xl font-bold text-ink-primary mt-1">{kpi.value}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Branch Comparison & Super Admin Branch Switcher */}
      <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="font-bold text-base text-ink-primary flex items-center gap-2">
          <Building2 className="w-5 h-5 text-brand-action" /> Branch Revenue &amp; Occupancy Comparison
        </h2>

        {loading ? (
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-brand-action" /> Loading branch analytics...
          </div>
        ) : (
          <div className="space-y-4">
            {overview?.branches.map((b) => {
              const barPct = Math.max(4, Math.round((b.revenue / maxRevenue) * 100));
              return (
                <div key={b.id} className="p-4 rounded-xl border border-surface-border bg-surface-canvas/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-ink-primary">
                        {b.name} <span className="text-xs font-normal text-ink-muted">({b.state})</span>
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {b.availableRooms} Clean • {b.occupiedRooms} Occupied • {b.dirtyRooms} Dirty •{' '}
                        {b.maintenanceRooms} Maintenance • {b.departmentsCount} Depts
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="font-bold text-sm text-brand-action">{formatNaira(b.revenue)}</div>
                        <div className="text-[11px] text-ink-muted">{b.occupancyRate}% Occupancy</div>
                      </div>
                      {isSuperAdmin && (
                        <Link
                          href={`/dashboard/branch?branchId=${b.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-action text-ink-inverse text-[11px] font-bold hover:bg-brand-action-hover transition"
                        >
                          Manage Branch <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-border overflow-hidden">
                    <div
                      className="h-full bg-brand-action rounded-full transition-all"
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
        <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-brand-action" />
            <h2 className="font-bold text-base text-ink-primary">Branch Builder Wizard (Dynamic)</h2>
          </div>

          <form onSubmit={handleCreateBranch} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                placeholder="URL Slug (e.g. bauchi)"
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
              <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Active Branch Departments
              </div>
              <div className="flex flex-wrap gap-2">
                {DEPARTMENT_KEYS.map((key) => {
                  const active = selectedDepts.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleDept(key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        active
                          ? 'bg-brand-action text-ink-inverse border-brand-action shadow-xs'
                          : 'bg-surface-canvas text-ink-muted border-surface-border hover:border-brand-action hover:text-ink-primary'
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
              className="px-5 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover disabled:opacity-50 transition"
            >
              {creatingBranch ? 'Creating Branch...' : 'Launch New Branch'}
            </button>
          </form>
        </section>
      )}

      {/* Super Admin Staff Invite */}
      {isSuperAdmin && (
        <section className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-brand-action" />
            <h2 className="font-bold text-base text-ink-primary">
              Authorize & Invite Staff (Managers, Front Desk, Housekeeping, Accounts)
            </h2>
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
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
            <select
              value={inviteBranchId}
              disabled={inviteRole === 'super_admin' || inviteRole === 'corporate_viewer'}
              onChange={(e) => setInviteBranchId(e.target.value)}
              className={`${INPUT_CLASS} disabled:bg-surface-canvas disabled:text-ink-muted`}
            >
              {inviteRole === 'super_admin' || inviteRole === 'corporate_viewer' ? (
                <option value="">Global HQ</option>
              ) : (
                overview?.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))
              )}
            </select>
            <button
              type="submit"
              disabled={inviting}
              className="px-4 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover disabled:opacity-50 transition"
            >
              {inviting ? 'Inviting...' : 'Send Invite'}
            </button>
          </form>
        </section>
      )}

      {/* Global Staff Directory */}
      <section className="bg-surface-card rounded-2xl border border-surface-border shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-surface-border flex items-center justify-between">
          <h2 className="font-bold text-sm text-ink-primary">Staff Authorization Directory</h2>
          <span className="text-xs text-ink-muted">{staff.length} Staff</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px]">
              <tr>
                <th className="px-5 py-3">Staff</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Branch</th>
                <th className="px-5 py-3">Status</th>
                {isSuperAdmin && <th className="px-5 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {staff.map((m) => (
                <tr key={m.id} className="hover:bg-surface-canvas/50 transition">
                  <td className="px-5 py-3">
                    <div className="font-semibold text-ink-primary">{m.fullName}</div>
                    <div className="text-[11px] text-ink-muted">{m.email}</div>
                  </td>
                  <td className="px-5 py-3 font-medium text-ink-primary">
                    {isSuperAdmin && m.id !== staffProfile?.id ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m, e.target.value as StaffRole)}
                        className="px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand-action"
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
                  <td className="px-5 py-3 text-ink-muted">
                    {isSuperAdmin && m.id !== staffProfile?.id && !isCorporateRole(m.role) ? (
                      <select
                        value={m.branchId || ''}
                        onChange={(e) => handleRoleChange(m, m.role, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-surface-border bg-surface-card text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand-action"
                      >
                        {overview?.branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      m.branch?.name || 'Global HQ'
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        m.isActive
                          ? 'bg-brand-action-subtle text-brand-action border border-brand-action/30'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {m.isActive ? 'ACTIVE' : 'REVOKED'}
                    </span>
                  </td>
                  {isSuperAdmin && (
                    <td className="px-5 py-3 text-right">
                      {m.id !== staffProfile?.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(m)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                            m.isActive
                              ? 'bg-red-50 text-red-700 hover:bg-red-100'
                              : 'bg-brand-action-subtle text-brand-action hover:bg-brand-action hover:text-ink-inverse'
                          }`}
                        >
                          {m.isActive ? (
                            <>
                              <UserX className="w-3.5 h-3.5" /> Revoke
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5" /> Activate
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
