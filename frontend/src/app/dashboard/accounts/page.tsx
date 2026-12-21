'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, CreditCard, Download, Landmark, Loader2, Receipt, Search, Smartphone } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { AccountsLedgerResponse, fetchAccountsLedger } from '@/lib/api';
import { downloadPaymentReportPdf } from '@/lib/pdf-report';
import { getStaffIdentity } from '@/lib/staff-identity';
import { formatNaira, formatPaymentMethod } from '@/lib/utils';

const METHOD_META: Record<
  string,
  { label: string; filterLabel: string; icon: React.ComponentType<{ className?: string }> }
> = {
  PAYSTACK: { label: 'Online Payments', filterLabel: 'Online', icon: Smartphone },
  POS: { label: 'POS Card', filterLabel: 'POS Card', icon: CreditCard },
  BANK_TRANSFER: { label: 'Bank Transfer', filterLabel: 'Bank Transfer', icon: Landmark },
  CASH: { label: 'Cash', filterLabel: 'Cash', icon: Banknote },
};

export default function AccountsDashboardPage() {
  const { staffProfile } = useAuth();
  const { settings } = useSiteSettings();
  const [ledger, setLedger] = useState<AccountsLedgerResponse | null>(null);
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAccountsLedger({
        branchId: staffProfile?.branchId ?? undefined,
        method: methodFilter,
      });
      setLedger(data);
    } finally {
      setLoading(false);
    }
  }, [staffProfile?.branchId, methodFilter]);

  useEffect(() => {
    if (staffProfile) loadLedger();
  }, [staffProfile, loadLedger]);

  const exportPdf = () => {
    if (!ledger) return;
    const identity = getStaffIdentity(staffProfile);
    const activeFilterLabel =
      methodFilter === 'ALL' ? 'All Payment Methods' : METHOD_META[methodFilter]?.label || methodFilter;

    downloadPaymentReportPdf(
      {
        hotelName: settings.websiteName || 'Travel View Hotel',
        preparedBy: `${identity.displayName} (${identity.titleLabel})`,
        branchScope: staffProfile?.branch?.name || 'All Branches',
        filterLabel: activeFilterLabel,
        totalRevenue: ledger.totalVerifiedRevenue ?? 0,
        totalsByMethod: {
          PAYSTACK: ledger.totalsByMethod?.PAYSTACK ?? 0,
          POS: ledger.totalsByMethod?.POS ?? 0,
          BANK_TRANSFER: ledger.totalsByMethod?.BANK_TRANSFER ?? 0,
          CASH: ledger.totalsByMethod?.CASH ?? 0,
        },
        rows: ledger.transactions.map((t) => ({
          bookingRef: t.booking.bookingRef,
          reference: t.reference,
          guestName: t.booking.guestName,
          categoryName: t.booking.category.name,
          branchName: t.branch.name,
          methodLabel: formatPaymentMethod(t.method),
          statusLabel:
            t.status === 'SUCCESS' ? 'Paid' : t.status === 'PENDING' ? 'Pending' : 'Failed',
          amount: Number(t.amount) || 0,
          dateText: t.verifiedAt
            ? new Date(t.verifiedAt).toLocaleDateString('en-NG', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })
            : '-',
        })),
      },
      `travelview-payment-report-${new Date().toISOString().slice(0, 10)}.pdf`
    );
  };

  return (
    <DashboardShell
      title="Accounts & Finance"
      subtitle="See all guest payments and download reports"
      allowedRoles={['accounts', 'branch_manager', 'corporate_viewer', 'super_admin']}
    >
      {/* Totals by Settlement Channel */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="col-span-2 lg:col-span-1 bg-gradient-to-br from-[#08211A] to-[#144537] text-white rounded-2xl p-5 shadow-luxury border border-[#C5A059]/40 flex flex-col justify-between gap-2">
          <div className="text-[10px] uppercase tracking-[0.18em] text-[#E5C98B] font-semibold">
            Total Money Received
          </div>
          <div className="font-serif text-2xl font-semibold tabular-nums">
            {formatNaira(ledger?.totalVerifiedRevenue ?? 0)}
          </div>
          <div className="text-[11px] text-white/70">
            {ledger?.transactions.length ?? 0} payments
          </div>
        </div>

        {['PAYSTACK', 'POS', 'BANK_TRANSFER', 'CASH'].map((m) => {
          const meta = METHOD_META[m];
          const Icon = meta.icon;
          return (
            <div
              key={m}
              className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
                  {meta.label}
                </span>
                <Icon className="w-4 h-4 text-[#B8924A]" />
              </div>
              <div className="font-serif text-xl font-semibold text-ink-primary tabular-nums">
                {formatNaira(ledger?.totalsByMethod[m] ?? 0)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Pills & Export */}
      <div className="bg-surface-card rounded-2xl border border-surface-border p-4 shadow-luxury flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'PAYSTACK', 'POS', 'BANK_TRANSFER', 'CASH'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethodFilter(m)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                methodFilter === m
                  ? 'bg-[#0D3127] text-white shadow-sm'
                  : 'bg-surface-canvas border border-surface-border text-ink-muted hover:border-[#1B5A48] hover:text-ink-primary'
              }`}
            >
              {m === 'ALL' ? 'All' : METHOD_META[m]?.filterLabel || m}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={exportPdf}
          disabled={loading || !ledger}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition shadow-sm"
        >
          <Download className="w-4 h-4 text-[#E5C98B]" /> Download Payment Report (PDF)
        </button>
      </div>

      {/* Ledger Table */}
      <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Receipt className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              Recent Payments
            </h2>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guest or booking code..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-surface-canvas border border-surface-border text-xs text-ink-primary placeholder:text-ink-muted/70 focus:outline-none focus:border-[#1B5A48]"
              />
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-canvas border border-surface-border text-[11px] font-semibold text-ink-muted">
              {(ledger?.transactions ?? []).filter((tx) => {
                if (!searchQuery.trim()) return true;
                const q = searchQuery.toLowerCase();
                return (
                  tx.booking.bookingRef.toLowerCase().includes(q) ||
                  tx.booking.guestName.toLowerCase().includes(q) ||
                  tx.reference.toLowerCase().includes(q)
                );
              }).length}{' '}
              payments
            </span>
          </div>
        </div>

        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-[#1B5A48]" /> Loading payments...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px] tracking-[0.12em]">
                <tr>
                  <th className="px-6 py-3.5">Booking Code</th>
                  <th className="px-5 py-3.5">Guest &amp; Room Type</th>
                  <th className="px-5 py-3.5">Branch</th>
                  <th className="px-5 py-3.5">Paid By</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {(ledger?.transactions ?? []).filter((tx) => {
                  if (!searchQuery.trim()) return true;
                  const q = searchQuery.toLowerCase();
                  return (
                    tx.booking.bookingRef.toLowerCase().includes(q) ||
                    tx.booking.guestName.toLowerCase().includes(q) ||
                    tx.reference.toLowerCase().includes(q)
                  );
                }).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-ink-muted">
                      No payments found for this filter.
                    </td>
                  </tr>
                ) : (
                  (ledger?.transactions ?? [])
                    .filter((tx) => {
                      if (!searchQuery.trim()) return true;
                      const q = searchQuery.toLowerCase();
                      return (
                        tx.booking.bookingRef.toLowerCase().includes(q) ||
                        tx.booking.guestName.toLowerCase().includes(q) ||
                        tx.reference.toLowerCase().includes(q)
                      );
                    })
                    .map((tx) => (
                    <tr key={tx.id} className="hover:bg-surface-canvas/60 transition">
                      <td className="px-6 py-3.5">
                        <div className="font-mono font-semibold text-ink-primary">
                          {tx.booking.bookingRef}
                        </div>
                        <div className="text-[10px] text-ink-muted font-mono mt-0.5">
                          {tx.reference}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-ink-primary">{tx.booking.guestName}</div>
                        <div className="text-[11px] text-ink-muted">{tx.booking.category.name}</div>
                      </td>
                      <td className="px-5 py-3.5 text-ink-muted">{tx.branch.name}</td>
                      <td className="px-5 py-3.5 font-semibold text-ink-primary">
                        {formatPaymentMethod(tx.method)}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                            tx.status === 'SUCCESS'
                              ? 'bg-[#E9F3EF] text-[#134738] border-[#CBE2D9] dark:bg-[#113036] dark:text-[#8DD3BC] dark:border-[#1E4D3E]'
                              : tx.status === 'PENDING'
                              ? 'bg-[#F8F2E4] text-[#8E6A26] border-[#E7D6B1]'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {tx.status === 'SUCCESS'
                            ? 'Paid'
                            : tx.status === 'PENDING'
                            ? 'Pending'
                            : 'Failed'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right font-semibold text-[#144537] dark:text-[#8DD3BC] tabular-nums">
                        {formatNaira(tx.amount)}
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
