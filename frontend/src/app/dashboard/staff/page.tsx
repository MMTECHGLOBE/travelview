'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Branch,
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
  Loader2,
  PlusCircle,
  UserCheck,
  UserCog,
  UserPlus,
  UserX,
} from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import {
  createBranch,
  fetchPublicBranches,
  fetchStaffList,
  inviteStaff,
  updateStaffRole,
  updateStaffStatus,
} from '@/lib/api';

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

const BRANCH_INVITABLE_ROLES: StaffRole[] = [
  'front_desk',
  'housekeeping',
  'accounts',
  'kitchen',
  'procurement',
  'food_and_beverage',
];

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] transition';

export default function StaffManagementPage() {
  const { staffProfile } = useAuth();
  const isSuperAdmin = staffProfile?.role === 'super_admin';
  const isBranchManager = staffProfile?.role === 'branch_manager';
  const canInvite = isSuperAdmin || isBranchManager;

  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Invite Form
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>(
    isBranchManager ? 'front_desk' : 'branch_manager'
  );
  const [inviteBranchId, setInviteBranchId] = useState('');
  const [inviting, setInviting] = useState(false);

  // Branch Builder Wizard (Super Admin only)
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

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [branchList, staffList] = await Promise.all([
        fetchPublicBranches(),
        fetchStaffList(isBranchManager ? staffProfile?.branchId ?? undefined : undefined),
      ]);
      setBranches(branchList);
      setStaff(staffList);
      if (!inviteBranchId) {
        if (isBranchManager && staffProfile?.branchId) {
          setInviteBranchId(staffProfile.branchId);
        } else if (branchList[0]) {
          setInviteBranchId(branchList[0].id);
        }
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load staff directory.',
      });
    } finally {
      setLoading(false);
    }
  }, [isBranchManager, staffProfile?.branchId, inviteBranchId]);

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canInvite) return;
    setInviting(true);
    setFeedback(null);
    try {
      const isCorp = inviteRole === 'super_admin' || inviteRole === 'corporate_viewer';
      const targetBranch = isBranchManager
        ? staffProfile?.branchId ?? null
        : isCorp
        ? null
        : inviteBranchId || null;

      const result = await inviteStaff({
        email: inviteEmail,
        fullName: inviteName,
        role: inviteRole,
        branchId: targetBranch,
      });
      setFeedback({
        type: 'ok',
        text: result.invitationSent
          ? `Invitation email sent to ${result.staffProfile.email}.`
          : `Access provisioned for ${result.staffProfile.email}. Invite link: ${result.inviteUrl || ''}`,
      });
      setInviteName('');
      setInviteEmail('');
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

  const handleRoleChange = async (
    member: StaffProfile,
    nextRole: StaffRole,
    nextBranchId?: string | null
  ) => {
    if (!isSuperAdmin) return;
    const resolvedBranchId = isCorporateRole(nextRole)
      ? null
      : nextBranchId ?? member.branchId ?? branches[0]?.id ?? null;

    if (!isCorporateRole(nextRole) && !resolvedBranchId) {
      setFeedback({ type: 'err', text: 'Create a branch first before assigning a branch role.' });
      return;
    }

    try {
      await updateStaffRole(member.id, { role: nextRole, branchId: resolvedBranchId });
      setFeedback({ type: 'ok', text: `Updated ${member.fullName} to ${ROLE_LABELS[nextRole]}.` });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Role update failed.',
      });
    }
  };

  const handleToggleStatus = async (member: StaffProfile) => {
    if (!canInvite) return;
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
        text: `Property "${created.name}" launched dynamically at /branches/${created.slug}.`,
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
        text: err instanceof Error ? err.message : 'Failed to create property.',
      });
    } finally {
      setCreatingBranch(false);
    }
  };

  const invitableRoles = isSuperAdmin ? STAFF_ROLES : BRANCH_INVITABLE_ROLES;

  return (
    <DashboardShell
      title="Staff & Property Governance"
      subtitle="Team Authorization, Role Access Control & New Property Onboarding"
      allowedRoles={['super_admin', 'corporate_viewer', 'branch_manager']}
    >
      {feedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#E9F3EF] border-[#CBE2D9] text-[#134738] dark:bg-[#103227] dark:border-[#1E5342] dark:text-[#8DD3BC]'
              : 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Invite Staff */}
      {canInvite && (
        <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Authorize &amp; Invite Team Member
              </h2>
              <p className="text-[11px] text-ink-muted">
                Provision secure role-scoped workspace access via email invitation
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
              {invitableRoles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <select
              value={inviteBranchId}
              disabled={isBranchManager || inviteRole === 'super_admin' || inviteRole === 'corporate_viewer'}
              onChange={(e) => setInviteBranchId(e.target.value)}
              className={`${INPUT_CLASS} disabled:opacity-60`}
            >
              {inviteRole === 'super_admin' || inviteRole === 'corporate_viewer' ? (
                <option value="">Global HQ</option>
              ) : (
                branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))
              )}
            </select>
            <button
              type="submit"
              disabled={inviting}
              className="px-4 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition"
            >
              {inviting ? 'Sending Invite...' : 'Send Invitation'}
            </button>
          </form>
        </section>
      )}

      {/* Staff Directory */}
      <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE5] dark:border-[#17332A] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCog className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              Staff Authorization Directory
            </h2>
          </div>
          <span className="text-xs text-ink-muted">{staff.length} Staff</span>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B5A48]" /> Loading staff directory...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] dark:bg-[#0A1B16] text-[10px] uppercase tracking-[0.14em] text-ink-muted border-b border-[#EFECE5] dark:border-[#17332A]">
                <tr>
                  <th className="px-5 py-3.5">Staff Member</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Property</th>
                  <th className="px-4 py-3.5">Status</th>
                  {canInvite && <th className="px-5 py-3.5 text-right">Access</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EFE8] dark:divide-[#163128]">
                {staff.map((m) => (
                  <tr
                    key={m.id}
                    className="hover:bg-[#FAF9F6] dark:hover:bg-[#102921] transition"
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-ink-primary">{m.fullName}</div>
                      <div className="text-[11px] text-ink-muted">{m.email}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      {isSuperAdmin && m.id !== staffProfile?.id ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m, e.target.value as StaffRole)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E6E3DA] dark:border-[#1B3A30] bg-white dark:bg-[#0A1B16] text-xs text-ink-primary"
                        >
                          {STAFF_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-medium text-ink-primary">{ROLE_LABELS[m.role]}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-ink-muted">
                      {isSuperAdmin && m.id !== staffProfile?.id && !isCorporateRole(m.role) ? (
                        <select
                          value={m.branchId || ''}
                          onChange={(e) => handleRoleChange(m, m.role, e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E6E3DA] dark:border-[#1B3A30] bg-white dark:bg-[#0A1B16] text-xs text-ink-primary"
                        >
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        m.branch?.name || 'Global HQ'
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                          m.isActive
                            ? 'bg-[#E9F3EF] text-[#134738] border-[#CBE2D9] dark:bg-[#103227] dark:text-[#8DD3BC] dark:border-[#1E5342]'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {m.isActive ? 'ACTIVE' : 'REVOKED'}
                      </span>
                    </td>
                    {canInvite && (
                      <td className="px-5 py-3.5 text-right">
                        {m.id !== staffProfile?.id && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(m)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                              m.isActive
                                ? 'bg-red-50 text-red-700 hover:bg-red-100'
                                : 'bg-[#E9F3EF] text-[#134738] hover:bg-[#0D3127] hover:text-white'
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
        )}
      </section>

      {/* Super Admin Branch Builder Wizard */}
      {isSuperAdmin && (
        <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FBF6EA] dark:bg-[#2A2213] text-[#B8924A] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Launch New Hotel Property (Branch Builder)
              </h2>
              <p className="text-[11px] text-ink-muted">
                Dynamically provision a new property storefront and operational departments
              </p>
            </div>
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
                placeholder="Property Email"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Active Property Departments
              </div>
              <div className="flex flex-wrap gap-2">
                {DEPARTMENT_KEYS.map((key) => {
                  const active = selectedDepts.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setSelectedDepts((prev) =>
                          prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                        active
                          ? 'bg-[#0D3127] text-white border-[#0D3127]'
                          : 'bg-[#FAF9F6] dark:bg-[#0A1B16] text-ink-muted border-[#E6E3DA] dark:border-[#1B3A30] hover:text-ink-primary'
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition"
            >
              <PlusCircle className="w-4 h-4 text-[#E5C98B]" />
              <span>{creatingBranch ? 'Provisioning Property...' : 'Launch New Property'}</span>
            </button>
          </form>
        </section>
      )}
    </DashboardShell>
  );
}
