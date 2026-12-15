'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Loader2, Mail, Phone, Search, Users } from 'lucide-react';
import { Branch } from '@citystar/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchOpsGuests, fetchPublicBranches, GuestDirectoryItem } from '@/lib/api';
import { formatNaira } from '@/lib/utils';

export default function GuestManagementPage() {
  const { staffProfile } = useAuth();
  const canFilterBranch =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [search, setSearch] = useState('');
  const [vipOnly, setVipOnly] = useState(false);
  const [guests, setGuests] = useState<GuestDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (canFilterBranch) {
      fetchPublicBranches().then(setBranches).catch(() => {});
    }
  }, [canFilterBranch]);

  const loadGuests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchOpsGuests({
        branchId: canFilterBranch && branchId ? branchId : undefined,
        search: search.trim() || undefined,
      });
      setGuests(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load guest directory.');
    } finally {
      setLoading(false);
    }
  }, [branchId, search, canFilterBranch]);

  useEffect(() => {
    if (!staffProfile) return;
    const t = setTimeout(loadGuests, 180);
    return () => clearTimeout(t);
  }, [staffProfile, loadGuests]);

  const visibleGuests = useMemo(
    () => (vipOnly ? guests.filter((g) => g.isVip) : guests),
    [guests, vipOnly]
  );

  const stats = useMemo(
    () => ({
      total: guests.length,
      inHouse: guests.filter((g) => g.currentStatus === 'IN_HOUSE').length,
      vips: guests.filter((g) => g.isVip).length,
      totalSpend: guests.reduce((sum, g) => sum + g.totalSpend, 0),
    }),
    [guests]
  );

  return (
    <DashboardShell
      title="Guest Management"
      subtitle="Guest Profiles, Stay History, VIP Recognition & Lifetime Value"
      allowedRoles={['super_admin', 'corporate_viewer', 'branch_manager', 'front_desk']}
    >
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Registered Guests', value: String(stats.total) },
          { label: 'Currently In-House', value: String(stats.inHouse) },
          { label: 'VIP & Returning Guests', value: String(stats.vips) },
          { label: 'Verified Guest Spend', value: formatNaira(stats.totalSpend) },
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

      {/* Search & Filter */}
      <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-5 shadow-luxury flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guests by full name, email, or phone number..."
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

        <button
          type="button"
          onClick={() => setVipOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold border transition ${
            vipOnly
              ? 'bg-[#0D3127] text-[#E5C98B] border-[#C5A059]/60 shadow-sm'
              : 'bg-[#FAF9F6] dark:bg-[#0A1B16] text-ink-muted border-[#E6E3DA] dark:border-[#1B3A30] hover:text-ink-primary'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>VIP Only</span>
        </button>
      </section>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs">
          {error}
        </div>
      )}

      {/* Directory Table */}
      <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE5] dark:border-[#17332A] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              Hospitality Guest Profiles
            </h2>
          </div>
          <span className="text-xs text-ink-muted">{visibleGuests.length} guests</span>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B5A48]" /> Loading guest directory...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] dark:bg-[#0A1B16] text-[10px] uppercase tracking-[0.14em] text-[#6B7A74] dark:text-[#8AA99D] border-b border-[#EFECE5] dark:border-[#17332A]">
                <tr>
                  <th className="px-5 py-3.5">Guest</th>
                  <th className="px-4 py-3.5">Contact</th>
                  <th className="px-4 py-3.5">Recent Stay</th>
                  <th className="px-4 py-3.5">Stays &amp; Nights</th>
                  <th className="px-4 py-3.5">Lifetime Spend</th>
                  <th className="px-5 py-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EFE8] dark:divide-[#163128]">
                {visibleGuests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-ink-muted">
                      No guest profiles found.
                    </td>
                  </tr>
                ) : (
                  visibleGuests.map((g) => (
                    <tr
                      key={g.id}
                      className="hover:bg-[#FAF9F6] dark:hover:bg-[#102921] transition"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink-primary">{g.guestName}</span>
                          {g.isVip && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FBF6EA] dark:bg-[#2A2213] border border-[#E5CFA0] dark:border-[#534222] text-[#9A7228] dark:text-[#E5C98B] text-[9px] font-bold uppercase tracking-wider">
                              <Award className="w-2.5 h-2.5" /> VIP
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-ink-muted space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3 h-3 text-[#1B5A48]" /> {g.guestPhone}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <Mail className="w-3 h-3 text-[#B8924A]" /> {g.guestEmail}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-ink-primary">{g.lastCategoryName}</div>
                        <div className="text-[11px] text-ink-muted">
                          {g.lastBranchName} · {g.lastCheckIn}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        <div className="font-semibold text-ink-primary">
                          {g.totalStays} stay{g.totalStays === 1 ? '' : 's'}
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {g.totalNights} night{g.totalNights === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#144537] dark:text-[#8DD3BC] tabular-nums whitespace-nowrap">
                        {formatNaira(g.totalSpend)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                            g.currentStatus === 'IN_HOUSE'
                              ? 'bg-[#E9F3EF] text-[#134738] border-[#CBE2D9] dark:bg-[#103227] dark:text-[#8DD3BC] dark:border-[#1E5342]'
                              : g.currentStatus === 'UPCOMING'
                              ? 'bg-[#F8F2E4] text-[#8E6A26] border-[#E7D6B1] dark:bg-[#2A2213] dark:text-[#E5C98B] dark:border-[#4B3C1F]'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {g.currentStatus.replace('_', ' ')}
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
