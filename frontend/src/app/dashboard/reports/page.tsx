'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Download, Loader2, ShieldCheck } from 'lucide-react';
import { Branch } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchPublicBranches } from '@/lib/api';
import {
  AuditLogEntry,
  fetchAuditLogs,
  fetchOpsReports,
  OpsReportsResponse,
} from '@/lib/ops-api';
import { formatNaira } from '@/lib/utils';

export default function OpsReportsAndAuditPage() {
  const { staffProfile } = useAuth();
  const isCorporate =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';
  const canViewAudit = ['super_admin', 'corporate_viewer', 'branch_manager', 'accounts'].includes(
    staffProfile?.role || ''
  );

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [report, setReport] = useState<OpsReportsResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!staffProfile) return;
    if (isCorporate) {
      fetchPublicBranches().then(setBranches).catch(() => {});
    } else if (staffProfile.branchId) {
      setBranchId(staffProfile.branchId);
    }
  }, [staffProfile, isCorporate]);

  const effectiveBranchId = isCorporate
    ? branchId === 'ALL'
      ? undefined
      : branchId
    : staffProfile?.branchId ?? undefined;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rep, logs] = await Promise.all([
        fetchOpsReports({
          branchId: effectiveBranchId,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        canViewAudit
          ? fetchAuditLogs({ branchId: effectiveBranchId, module: moduleFilter })
          : Promise.resolve([]),
      ]);
      setReport(rep);
      setAuditLogs(logs);
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, startDate, endDate, moduleFilter, canViewAudit]);

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      ['Section', 'Metric', 'Value'],
      ['Kitchen', 'Total Orders', String(report.kitchen.totalOrders)],
      ['Kitchen', 'Served Orders', String(report.kitchen.servedOrders)],
      ['Kitchen', 'Served Sales (NGN)', String(report.kitchen.servedRevenue)],
      ['Kitchen', 'Ingredient Consumption Cost (NGN)', String(report.kitchen.ingredientConsumptionCost)],
      ['Kitchen', 'Food Wastage Cost (NGN)', String(report.kitchen.wastageCost)],
      ['Store', 'Total Items', String(report.store.totalItems)],
      ['Store', 'Low Stock Items', String(report.store.lowStockItems)],
      ['Store', 'Inventory Valuation (NGN)', String(report.store.inventoryValuation)],
      ['Store', 'Store Purchases (NGN)', String(report.store.purchasesCost)],
      ['Maintenance', 'Total Requests', String(report.maintenance.totalRequests)],
      ['Maintenance', 'Avg Completion Hours', String(report.maintenance.avgCompletionHours)],
      ['Maintenance', 'Total Repair Cost (NGN)', String(report.maintenance.totalRepairCost)],
      ['Diesel', 'Purchased Litres', String(report.diesel.purchasedLitres)],
      ['Diesel', 'Consumed Litres', String(report.diesel.consumedLitres)],
      ['Diesel', 'Generator Running Hours', String(report.diesel.generatorRunningHours)],
      ['Diesel', 'Diesel Purchase Cost (NGN)', String(report.diesel.purchaseCost)],
      ['Electricity', 'Total kWh Consumed', String(report.electricity.totalKwh)],
      ['Electricity', 'Estimated Electricity Cost (NGN)', String(report.electricity.estimatedCost)],
      ['Electricity', 'Electricity Bills Paid (NGN)', String(report.electricity.billsPaid)],
      ['Expenses', 'Total Operational Expense (NGN)', String(report.departmentalExpenses.totalOperationalExpense)],
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `travelview-ops-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardShell
      title="Operational Reports & Audit Trail"
      subtitle="Kitchen, Store, Maintenance, Diesel & Electricity performance reports and activity history"
      allowedRoles={[
        'super_admin',
        'corporate_viewer',
        'branch_manager',
        'accounts',
        'kitchen_manager',
        'store_manager',
        'maintenance_supervisor',
        'utilities_manager',
      ]}
    >
      {/* Filters & Export */}
      <div className="bg-surface-card rounded-2xl border border-surface-border p-4 shadow-luxury flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {isCorporate && branches.length > 0 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-surface-border bg-surface-canvas font-semibold text-ink-primary"
            >
              <option value="ALL">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-surface-border bg-surface-canvas text-ink-primary"
          />
          <span className="text-ink-muted">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-surface-border bg-surface-canvas text-ink-primary"
          />
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={!report}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50"
        >
          <Download className="w-4 h-4 text-[#E5C98B]" /> Export Operational Report (CSV)
        </button>
      </div>

      {loading || !report ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-5 h-5 animate-spin text-[#1B5A48]" /> Loading operational reports...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Total Operational Expense Highlight */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="col-span-2 bg-gradient-to-br from-[#08211A] to-[#144537] text-white rounded-2xl p-5 shadow-luxury border border-[#C5A059]/40">
              <div className="text-[10px] uppercase tracking-[0.16em] text-[#E5C98B] font-semibold">
                Total Departmental Expenses
              </div>
              <div className="font-serif text-2xl font-semibold mt-1.5 tabular-nums">
                {formatNaira(report.departmentalExpenses.totalOperationalExpense)}
              </div>
              <div className="text-[11px] text-white/75 mt-1">
                Store + Wastage + Maintenance + Diesel + Electricity
              </div>
            </div>
            {[
              { label: 'Store Purchases', val: formatNaira(report.departmentalExpenses.storePurchases) },
              { label: 'Maintenance Costs', val: formatNaira(report.departmentalExpenses.maintenanceRepairs) },
              { label: 'Diesel Spend', val: formatNaira(report.departmentalExpenses.dieselPurchases) },
              { label: 'Electricity Cost', val: formatNaira(report.departmentalExpenses.electricityExpenses) },
            ].map((c) => (
              <div key={c.label} className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
                <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
                  {c.label}
                </div>
                <div className="font-serif text-lg font-semibold text-ink-primary mt-1.5 tabular-nums">
                  {c.val}
                </div>
              </div>
            ))}
          </div>

          {/* 5 Module Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-2">
              <h3 className="font-serif text-base font-semibold text-ink-primary">Kitchen Activity</h3>
              <div className="flex justify-between"><span className="text-ink-muted">Total Orders</span><strong>{report.kitchen.totalOrders}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Served / Cancelled</span><strong>{report.kitchen.servedOrders} / {report.kitchen.cancelledOrders}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Served Sales</span><strong>{formatNaira(report.kitchen.servedRevenue)}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Ingredient Cost</span><strong>{formatNaira(report.kitchen.ingredientConsumptionCost)}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Food Wastage</span><strong className="text-red-700">{formatNaira(report.kitchen.wastageCost)}</strong></div>
            </div>

            <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-2">
              <h3 className="font-serif text-base font-semibold text-ink-primary">Store &amp; Inventory</h3>
              <div className="flex justify-between"><span className="text-ink-muted">Active Items</span><strong>{report.store.totalItems}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Low Stock Items</span><strong className="text-amber-700">{report.store.lowStockItems}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Inventory Valuation</span><strong>{formatNaira(report.store.inventoryValuation)}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Stock Movements</span><strong>{report.store.totalMovements}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Pending / Approved Adj.</span><strong>{report.store.pendingAdjustments} / {report.store.approvedAdjustments}</strong></div>
            </div>

            <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-2">
              <h3 className="font-serif text-base font-semibold text-ink-primary">Maintenance</h3>
              <div className="flex justify-between"><span className="text-ink-muted">Total Requests</span><strong>{report.maintenance.totalRequests}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Open / Awaiting Verify</span><strong>{report.maintenance.openRequests} / {report.maintenance.completedAwaitingVerification}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Verified Completed</span><strong>{report.maintenance.verifiedRequests}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Avg Completion Time</span><strong>{report.maintenance.avgCompletionHours} hrs</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Total Repair Cost</span><strong>{formatNaira(report.maintenance.totalRepairCost)}</strong></div>
            </div>

            <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-2">
              <h3 className="font-serif text-base font-semibold text-ink-primary">Diesel &amp; Generators</h3>
              <div className="flex justify-between"><span className="text-ink-muted">Purchased</span><strong>{report.diesel.purchasedLitres} L</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Consumed</span><strong>{report.diesel.consumedLitres} L</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Generator Hours</span><strong>{report.diesel.generatorRunningHours} hrs</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Purchase Cost</span><strong>{formatNaira(report.diesel.purchaseCost)}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Abnormal Alerts</span><strong className="text-red-700">{report.diesel.abnormalAlerts}</strong></div>
            </div>

            <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-2">
              <h3 className="font-serif text-base font-semibold text-ink-primary">Electricity</h3>
              <div className="flex justify-between"><span className="text-ink-muted">Units Consumed</span><strong>{report.electricity.totalKwh} kWh</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Estimated Cost</span><strong>{formatNaira(report.electricity.estimatedCost)}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">Bills Paid</span><strong>{formatNaira(report.electricity.billsPaid)}</strong></div>
              <div className="flex justify-between"><span className="text-ink-muted">High Usage Alerts</span><strong className="text-red-700">{report.electricity.abnormalAlerts}</strong></div>
            </div>
          </div>

          {/* Immutable Audit Trail */}
          {canViewAudit && (
            <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
              <div className="px-6 py-4 border-b border-surface-border flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
                  <h2 className="font-serif text-base font-semibold text-ink-primary">
                    Centralized Audit Trail (Read-Only)
                  </h2>
                </div>
                <select
                  value={moduleFilter}
                  onChange={(e) => setModuleFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-surface-border bg-surface-canvas text-xs font-semibold"
                >
                  <option value="ALL">All Modules</option>
                  <option value="KITCHEN">Kitchen</option>
                  <option value="STORE">Store</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="DIESEL">Diesel</option>
                  <option value="ELECTRICITY">Electricity</option>
                  <option value="ROOMS">Rooms</option>
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px]">
                    <tr>
                      <th className="px-5 py-3">Time</th>
                      <th className="px-5 py-3">Module</th>
                      <th className="px-5 py-3">Action</th>
                      <th className="px-5 py-3">Branch</th>
                      <th className="px-5 py-3">Staff</th>
                      <th className="px-5 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-ink-muted">
                          <ClipboardList className="w-5 h-5 mx-auto mb-2 opacity-50" />
                          No audit records found yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-5 py-3 text-ink-muted whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="px-5 py-3 font-bold text-[10px] text-[#B8924A]">
                            {log.module}
                          </td>
                          <td className="px-5 py-3 font-mono text-[11px]">{log.action}</td>
                          <td className="px-5 py-3 text-ink-muted">
                            {log.branch?.name || 'Head Office'}
                          </td>
                          <td className="px-5 py-3 font-medium text-ink-primary">
                            {log.performedByName}
                          </td>
                          <td className="px-5 py-3 text-ink-muted">{log.summary}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
