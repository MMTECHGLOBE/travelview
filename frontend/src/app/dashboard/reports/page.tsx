'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Loader2 } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import {
  BookingSourcesDonut,
  OccupancyTrendChart,
  RevenueAreaChart,
} from '@/components/dashboard/LuxuryCharts';
import { useAuth } from '@/context/AuthContext';
import {
  AccountsLedgerResponse,
  CommandCenterResponse,
  fetchAccountsLedger,
  fetchCommandCenter,
} from '@/lib/api';
import { formatNaira } from '@/lib/utils';

type DatePreset = 'today' | '7d' | '30d' | 'custom';

export default function ExecutiveReportsPage() {
  const { staffProfile } = useAuth();
  const canFilterBranch =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';

  const [preset, setPreset] = useState<DatePreset>('30d');
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [branchId, setBranchId] = useState('');

  const [report, setReport] = useState<CommandCenterResponse | null>(null);
  const [ledger, setLedger] = useState<AccountsLedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const [cmd, acc] = await Promise.all([
        fetchCommandCenter({
          preset,
          ...(preset === 'custom' ? { startDate, endDate } : {}),
          ...(canFilterBranch && branchId ? { branchId } : {}),
        }),
        fetchAccountsLedger({
          branchId: canFilterBranch && branchId ? branchId : undefined,
        }),
      ]);
      setReport(cmd);
      setLedger(acc);
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate, branchId, canFilterBranch]);

  useEffect(() => {
    if (staffProfile) loadReports();
  }, [staffProfile, loadReports]);

  const exportCsv = () => {
    if (!report) return;
    const headers = ['Date', 'Revenue (NGN)', 'Payments Count', 'Occupancy Rate (%)', 'Occupied Rooms'];
    const rows = report.revenueSeries.map((r, idx) => {
      const occ = report.occupancySeries[idx];
      return [
        r.date,
        String(r.revenue),
        String(r.transactions),
        String(occ?.occupancyRate ?? 0),
        String(occ?.occupiedRooms ?? 0),
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hospitality-report-${report.range.startDate}-to-${report.range.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const methodTotals = ledger?.totalsByMethod || {
    PAYSTACK: 0,
    POS: 0,
    BANK_TRANSFER: 0,
    CASH: 0,
  };

  return (
    <DashboardShell
      title="Executive Reports"
      subtitle="Financial Statements, Channel Mix, Occupancy Analytics & CSV Exports"
      allowedRoles={['super_admin', 'corporate_viewer', 'branch_manager', 'accounts']}
      headerActions={
        <button
          type="button"
          onClick={exportCsv}
          disabled={!report}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition"
        >
          <Download className="w-3.5 h-3.5 text-[#E5C98B]" />
          <span>Export CSV</span>
        </button>
      }
    >
      {/* Controls */}
      <section className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-4 shadow-luxury flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FAF9F6] dark:bg-[#0A1B16] border border-[#E6E3DA] dark:border-[#1B3A30]">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: 'custom', label: 'Custom Range' },
            ] as Array<{ id: DatePreset; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPreset(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                preset === t.id
                  ? 'bg-[#0D3127] text-white shadow-sm'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {preset === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] text-ink-primary"
              />
              <span className="text-ink-muted">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] text-ink-primary"
              />
            </div>
          )}

          {canFilterBranch && (report?.branches.length ?? 0) > 1 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E6E3DA] dark:border-[#1B3A30] bg-[#FAF9F6] dark:bg-[#0A1B16] text-xs font-medium text-ink-primary"
            >
              <option value="">All Branches</option>
              {report?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {loading && !report ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-5 h-5 animate-spin text-[#1B5A48]" /> Compiling executive report...
        </div>
      ) : (
        <>
          {/* Payment Methods Breakdown */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Paystack Online', value: methodTotals.PAYSTACK || 0 },
              { label: 'POS Terminal', value: methodTotals.POS || 0 },
              { label: 'Bank Transfer', value: methodTotals.BANK_TRANSFER || 0 },
              { label: 'Cash Settlement', value: methodTotals.CASH || 0 },
            ].map((m) => (
              <div
                key={m.label}
                className="bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-5 shadow-luxury"
              >
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#B8924A]">
                  {m.label}
                </div>
                <div className="font-serif text-xl sm:text-2xl font-semibold text-[#0B251E] dark:text-white mt-1.5 tabular-nums">
                  {formatNaira(m.value)}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-4">
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                Daily Revenue Curve
              </h3>
              <RevenueAreaChart data={report?.revenueSeries ?? []} />
            </div>

            <div className="xl:col-span-5 bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-4">
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                Daily Occupancy Trend
              </h3>
              <OccupancyTrendChart data={report?.occupancySeries ?? []} />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] p-6 shadow-luxury space-y-4">
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                Booking Channel Mix
              </h3>
              <BookingSourcesDonut sources={report?.bookingSources ?? []} />
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-[#0D211B] rounded-2xl border border-[#E7E4DC] dark:border-[#1B3A30] shadow-luxury overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EFECE5] dark:border-[#17332A] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
                <h3 className="font-serif text-lg font-semibold text-ink-primary">
                  Property Financial Summary
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] dark:bg-[#0A1B16] text-[10px] uppercase tracking-[0.14em] text-ink-muted border-b border-[#EFECE5] dark:border-[#17332A]">
                    <tr>
                      <th className="px-5 py-3">Property</th>
                      <th className="px-4 py-3">Rooms</th>
                      <th className="px-4 py-3">Occupancy</th>
                      <th className="px-5 py-3 text-right">Verified Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2EFE8] dark:divide-[#163128]">
                    {report?.branches.map((b) => (
                      <tr key={b.id}>
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-ink-primary">{b.name}</div>
                          <div className="text-[11px] text-ink-muted">{b.state}</div>
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-ink-muted">
                          {b.occupiedRooms} / {b.totalRooms}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-[#B8924A] tabular-nums">
                          {b.occupancyRate}%
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold text-[#144537] dark:text-[#8DD3BC] tabular-nums">
                          {formatNaira(b.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
