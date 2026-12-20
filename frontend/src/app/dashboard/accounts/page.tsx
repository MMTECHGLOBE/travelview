'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { AccountsLedgerResponse, fetchAccountsLedger } from '@/lib/api';
import { formatNaira } from '@/lib/utils';

const METHOD_LABELS: Record<string, string> = {
  PAYSTACK: 'Paystack',
  POS: 'POS terminal',
  BANK_TRANSFER: 'Bank transfer',
  CASH: 'Cash',
};

export default function AccountsDashboardPage() {
  const { staffProfile } = useAuth();
  const [ledger, setLedger] = useState<AccountsLedgerResponse | null>(null);
  const [methodFilter, setMethodFilter] = useState('ALL');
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

  const exportCsv = () => {
    if (!ledger) return;
    const rows = [
      [
        'Reference',
        'Booking Ref',
        'Branch',
        'Guest',
        'Category',
        'Method',
        'Status',
        'Amount (NGN)',
        'Verified At',
      ],
      ...ledger.transactions.map((t) => [
        t.reference,
        t.booking.bookingRef,
        t.branch.name,
        t.booking.guestName,
        t.booking.category.name,
        t.method,
        t.status,
        String(t.amount),
        t.verifiedAt || '',
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `travelview-accounts-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardShell
      title="Accounts & Finance"
      subtitle="Verified payments, settlement channels, and CSV export"
      allowedRoles={['accounts', 'branch_manager', 'corporate_viewer', 'super_admin']}
    >
      {/* Revenue Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="col-span-2 lg:col-span-1 bg-surface-card rounded-lg border border-brand-action/40 p-5 space-y-1">
          <div className="text-xs text-ink-muted">Total verified revenue</div>
          <div className="text-xl font-semibold tracking-tight text-ink-primary tabular-nums">
            {formatNaira(ledger?.totalVerifiedRevenue ?? 0)}
          </div>
        </div>

        {['PAYSTACK', 'POS', 'BANK_TRANSFER', 'CASH'].map((m) => (
          <div
            key={m}
            className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-1"
          >
            <div className="text-xs text-ink-muted">{METHOD_LABELS[m]}</div>
            <div className="text-lg font-semibold tracking-tight text-ink-primary tabular-nums">
              {formatNaira(ledger?.totalsByMethod[m] ?? 0)}
            </div>
          </div>
        ))}
      </div>

      {/* Filters & Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center rounded-md border border-surface-border bg-surface-card p-0.5">
          {['ALL', 'PAYSTACK', 'POS', 'BANK_TRANSFER', 'CASH'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethodFilter(m)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors duration-150 ease-out ${
                methodFilter === m
                  ? 'bg-brand-action text-ink-inverse'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              {m === 'ALL' ? 'All' : METHOD_LABELS[m]}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-brand-action text-ink-inverse text-xs font-medium hover:bg-brand-action-hover transition-colors duration-150 ease-out"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {/* Payment Feed Table */}
      <section className="bg-surface-card rounded-lg border border-surface-border overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-ink-primary">Payments</h2>
          <span className="text-xs text-ink-muted tabular-nums">
            {ledger?.transactions.length ?? 0} entries
          </span>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-brand-action" /> Loading ledger...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-canvas text-ink-muted border-b border-surface-border">
                <tr>
                  <th className="px-6 py-3 font-medium">Reference</th>
                  <th className="px-5 py-3 font-medium">Guest</th>
                  <th className="px-5 py-3 font-medium">Branch</th>
                  <th className="px-5 py-3 font-medium">Method</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {(ledger?.transactions ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-ink-muted">
                      No payment entries found.
                    </td>
                  </tr>
                ) : (
                  (ledger?.transactions ?? []).map((tx) => (
                    <tr
                      key={tx.id}
                      className="hover:bg-surface-canvas/60 transition-colors duration-150 ease-out"
                    >
                      <td className="px-6 py-3.5">
                        <div className="font-mono font-medium text-ink-primary tabular-nums">
                          {tx.booking.bookingRef}
                        </div>
                        <div className="text-[11px] text-ink-muted font-mono">{tx.reference}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-ink-primary">{tx.booking.guestName}</div>
                        <div className="text-ink-muted">{tx.booking.category.name}</div>
                      </td>
                      <td className="px-5 py-3.5 text-ink-muted">{tx.branch.name}</td>
                      <td className="px-5 py-3.5 text-ink-primary">
                        {METHOD_LABELS[tx.method] || tx.method}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border ${
                            tx.status === 'SUCCESS'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900'
                              : tx.status === 'PENDING'
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900'
                              : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right font-semibold text-ink-primary tabular-nums">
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
