'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Building2, Loader2, Plus, PowerOff, Receipt, Zap } from 'lucide-react';
import { Branch } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchPublicBranches } from '@/lib/api';
import {
  createElectricityMeter,
  ElectricityOverviewResponse,
  fetchElectricityOverview,
  recordElectricityBill,
  recordElectricityReading,
  recordPowerOutage,
  updateElectricityMeter,
} from '@/lib/ops-api';
import { formatNaira } from '@/lib/utils';

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] transition';

export default function ElectricityDashboardPage() {
  const { staffProfile } = useAuth();
  const isCorporate =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';
  const canWrite = ['super_admin', 'branch_manager', 'utilities_manager'].includes(
    staffProfile?.role || ''
  );

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>('ALL');
  const [data, setData] = useState<ElectricityOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Meter Form
  const [mName, setMName] = useState('');
  const [mNumber, setMNumber] = useState('');
  const [mType, setMType] = useState<'GRID' | 'GENERATOR_SUBMETER' | 'SOLAR'>('GRID');
  const [mTariff, setMTariff] = useState('200');
  const [mMaxDaily, setMMaxDaily] = useState('500');
  const [mInitial, setMInitial] = useState('0');

  // Reading Form
  const [rMeterId, setRMeterId] = useState('');
  const [rPrev, setRPrev] = useState('');
  const [rCurr, setRCurr] = useState('');
  const [rNotes, setRNotes] = useState('');

  // Bill Form
  const [bPeriod, setBPeriod] = useState('');
  const [bProvider, setBProvider] = useState('YEDC / Power Utility');
  const [bUnits, setBUnits] = useState('');
  const [bAmount, setBAmount] = useState('');
  const [bPaid, setBPaid] = useState('');
  const [bRef, setBRef] = useState('');

  // Outage Form
  const [oStart, setOStart] = useState('');
  const [oEnd, setOEnd] = useState('');
  const [oGenUsed, setOGenUsed] = useState(true);
  const [oNotes, setONotes] = useState('');

  // Tariff quick update
  const [tariffMeterId, setTariffMeterId] = useState<string | null>(null);
  const [tariffDraft, setTariffDraft] = useState('');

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
  const writeBranchId = effectiveBranchId || branches[0]?.id || '';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchElectricityOverview(effectiveBranchId);
      setData(res);
      if (!rMeterId && res.meters[0]) {
        setRMeterId(res.meters[0].id);
        setRPrev(String(res.meters[0].lastReadingKwh));
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not load electricity data.' });
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, rMeterId]);

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  const selectedMeter = (data?.meters ?? []).find((m) => m.id === rMeterId);
  const previewUnits =
    rPrev !== '' && rCurr !== '' ? Math.max(0, Number(rCurr) - Number(rPrev)) : 0;
  const previewCost = selectedMeter ? previewUnits * selectedMeter.tariffPerKwh : 0;

  const handleCreateMeter = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createElectricityMeter({
        branchId: writeBranchId,
        name: mName.trim(),
        meterNumber: mNumber.trim(),
        meterType: mType,
        tariffPerKwh: Number(mTariff),
        expectedDailyMaxKwh: mMaxDaily ? Number(mMaxDaily) : undefined,
        lastReadingKwh: Number(mInitial) || 0,
      });
      setMName('');
      setMNumber('');
      setFeedback({ type: 'ok', text: 'Electricity meter registered.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not register meter.' });
    }
  };

  const handleRecordReading = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordElectricityReading({
        branchId: writeBranchId,
        meterId: rMeterId,
        previousReadingKwh: Number(rPrev),
        currentReadingKwh: Number(rCurr),
        notes: rNotes.trim() || undefined,
      });
      setRPrev(rCurr);
      setRCurr('');
      setRNotes('');
      setFeedback({ type: 'ok', text: 'Electricity reading saved and cost calculated automatically.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not save reading.' });
    }
  };

  const handleRecordBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordElectricityBill({
        branchId: writeBranchId,
        billingPeriod: bPeriod.trim(),
        providerName: bProvider.trim(),
        unitsBilledKwh: bUnits ? Number(bUnits) : undefined,
        billAmount: Number(bAmount),
        amountPaid: Number(bPaid) || 0,
        paymentReference: bRef.trim() || undefined,
      });
      setBPeriod('');
      setBUnits('');
      setBAmount('');
      setBPaid('');
      setBRef('');
      setFeedback({ type: 'ok', text: 'Electricity bill recorded.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not record bill.' });
    }
  };

  const handleLogOutage = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordPowerOutage({
        branchId: writeBranchId,
        startedAt: oStart,
        endedAt: oEnd || undefined,
        generatorUsed: oGenUsed,
        notes: oNotes.trim() || undefined,
      });
      setOStart('');
      setOEnd('');
      setONotes('');
      setFeedback({ type: 'ok', text: 'Power outage logged.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not log outage.' });
    }
  };

  const handleSaveTariff = async (meterId: string) => {
    if (!tariffDraft || Number(tariffDraft) <= 0) return;
    setFeedback(null);
    try {
      await updateElectricityMeter(meterId, { tariffPerKwh: Number(tariffDraft) });
      setTariffMeterId(null);
      setFeedback({ type: 'ok', text: 'Electricity tariff updated.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not update tariff.' });
    }
  };

  const branchMeters = (data?.meters ?? []).filter((m) => !writeBranchId || m.branchId === writeBranchId);

  return (
    <DashboardShell
      title="Electricity Management"
      subtitle="Electricity meters, kWh usage, tariffs, bills, outages & branch comparison"
      allowedRoles={[
        'super_admin',
        'corporate_viewer',
        'branch_manager',
        'utilities_manager',
        'maintenance_supervisor',
        'accounts',
      ]}
    >
      {isCorporate && branches.length > 0 && (
        <div className="bg-surface-card rounded-2xl border border-surface-border px-5 py-3.5 shadow-luxury flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Branch Scope
          </span>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-surface-border text-xs font-semibold bg-surface-canvas text-ink-primary"
          >
            <option value="ALL">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.state})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-gradient-to-br from-[#08211A] to-[#144537] text-white rounded-2xl p-5 shadow-luxury border border-[#C5A059]/40">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[#E5C98B] font-semibold">
            Grid Consumption
          </div>
          <div className="font-serif text-2xl font-semibold mt-1.5 tabular-nums">
            {data?.summary.totalGridKwh ?? 0} kWh
          </div>
          <div className="text-[11px] text-white/70 mt-0.5">
            Gen sub-meter: {data?.summary.totalGeneratorSubmeterKwh ?? 0} kWh
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Estimated Cost
          </div>
          <div className="font-serif text-xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {formatNaira(data?.summary.totalEstimatedCost ?? 0)}
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Bills Paid
          </div>
          <div className="font-serif text-xl font-semibold text-[#144537] dark:text-[#8DD3BC] mt-1.5 tabular-nums">
            {formatNaira(data?.summary.totalBillsPaid ?? 0)}
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Power Outages
          </div>
          <div className="font-serif text-xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {data?.summary.totalOutageHours ?? 0} hrs
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-red-700 font-semibold">
            High Usage Alerts
          </div>
          <div className="font-serif text-xl font-semibold text-red-700 mt-1.5 tabular-nums">
            {data?.summary.abnormalReadingsCount ?? 0}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#E9F3EF] border-[#CBE2D9] text-[#134738]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Branch Comparison */}
      {(data?.branchComparison ?? []).length > 0 && (
        <section className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3">
          <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#134738]" /> Branch Electricity Usage Comparison
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data!.branchComparison.map((bc) => (
              <div
                key={bc.branchId}
                className="p-4 rounded-xl bg-surface-canvas border border-surface-border flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-semibold text-ink-primary">{bc.branchName}</div>
                  <div className="text-[11px] text-ink-muted">
                    Bills Paid: {formatNaira(bc.billsPaid)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-serif text-base font-semibold text-[#144537] dark:text-[#8DD3BC] tabular-nums">
                    {bc.totalKwh} kWh
                  </div>
                  <div className="text-[11px] text-[#B8924A] font-semibold tabular-nums">
                    Est. {formatNaira(bc.estimatedCost)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Meters List with Inline Tariff Update */}
      {(data?.meters ?? []).length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data!.meters.map((m) => (
            <div
              key={m.id}
              className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-serif text-base font-semibold text-ink-primary">{m.name}</div>
                  <div className="text-[11px] text-ink-muted">
                    #{m.meterNumber} · {m.meterType} · {m.branch.name}
                  </div>
                </div>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      setTariffMeterId(tariffMeterId === m.id ? null : m.id);
                      setTariffDraft(String(m.tariffPerKwh));
                    }}
                    className="text-[11px] font-semibold text-[#134738] dark:text-[#8DD3BC] hover:underline"
                  >
                    Edit Tariff
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-ink-muted">Last Reading: <strong>{m.lastReadingKwh} kWh</strong></span>
                <span className="font-semibold text-[#B8924A]">{formatNaira(m.tariffPerKwh)}/kWh</span>
              </div>
              {tariffMeterId === m.id && (
                <div className="flex gap-2 pt-2">
                  <input
                    type="number"
                    min={1}
                    value={tariffDraft}
                    onChange={(e) => setTariffDraft(e.target.value)}
                    className={`flex-1 ${INPUT_CLASS}`}
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveTariff(m.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#0D3127] text-white text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Forms */}
      {canWrite && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Record Reading */}
          <form
            onSubmit={handleRecordReading}
            className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
          >
            <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#B8924A]" /> Record Meter Reading
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                required
                value={rMeterId}
                onChange={(e) => {
                  setRMeterId(e.target.value);
                  const f = branchMeters.find((m) => m.id === e.target.value);
                  if (f) setRPrev(String(f.lastReadingKwh));
                }}
                className={`sm:col-span-2 ${INPUT_CLASS}`}
              >
                {branchMeters.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (#{m.meterNumber}) — {formatNaira(m.tariffPerKwh)}/kWh
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                required
                min={0}
                value={rPrev}
                onChange={(e) => setRPrev(e.target.value)}
                placeholder="Previous Reading (kWh)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                step="0.01"
                required
                min={0}
                value={rCurr}
                onChange={(e) => setRCurr(e.target.value)}
                placeholder="Current Reading (kWh)"
                className={INPUT_CLASS}
              />
              <input
                type="text"
                value={rNotes}
                onChange={(e) => setRNotes(e.target.value)}
                placeholder="Notes (optional)"
                className={`sm:col-span-2 ${INPUT_CLASS}`}
              />
            </div>
            <div className="p-3 rounded-xl bg-surface-canvas border border-surface-border text-xs flex justify-between">
              <span>Units Consumed: <strong>{previewUnits.toFixed(2)} kWh</strong></span>
              <span>Estimated Cost: <strong className="text-[#144537] dark:text-[#8DD3BC]">{formatNaira(previewCost)}</strong></span>
            </div>
            <button
              type="submit"
              disabled={!rMeterId}
              className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold disabled:opacity-50"
            >
              Save Meter Reading
            </button>
          </form>

          {/* Register Meter */}
          <form
            onSubmit={handleCreateMeter}
            className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
          >
            <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#134738]" /> Register Electricity Meter
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Meter Name (e.g. Main Grid Meter)"
                className={INPUT_CLASS}
              />
              <input
                type="text"
                required
                value={mNumber}
                onChange={(e) => setMNumber(e.target.value)}
                placeholder="Meter Number"
                className={INPUT_CLASS}
              />
              <select
                value={mType}
                onChange={(e) => setMType(e.target.value as typeof mType)}
                className={INPUT_CLASS}
              >
                <option value="GRID">Public Grid (PHCN/DisCo)</option>
                <option value="GENERATOR_SUBMETER">Generator Sub-Meter</option>
                <option value="SOLAR">Solar / Inverter</option>
              </select>
              <input
                type="number"
                required
                min={1}
                value={mTariff}
                onChange={(e) => setMTariff(e.target.value)}
                placeholder="Tariff per kWh (₦)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                min={0}
                value={mInitial}
                onChange={(e) => setMInitial(e.target.value)}
                placeholder="Initial Reading (kWh)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                min={1}
                value={mMaxDaily}
                onChange={(e) => setMMaxDaily(e.target.value)}
                placeholder="Alert Threshold (kWh)"
                className={INPUT_CLASS}
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold">
              Register Meter
            </button>
          </form>

          {/* Electricity Bill */}
          <form
            onSubmit={handleRecordBill}
            className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
          >
            <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#134738]" /> Record Electricity Bill / Payment
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={bPeriod}
                onChange={(e) => setBPeriod(e.target.value)}
                placeholder="Billing Period (e.g. Dec 2026)"
                className={INPUT_CLASS}
              />
              <input
                type="text"
                required
                value={bProvider}
                onChange={(e) => setBProvider(e.target.value)}
                placeholder="Provider Name"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                required
                min={1}
                value={bAmount}
                onChange={(e) => setBAmount(e.target.value)}
                placeholder="Bill Amount (₦)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                min={0}
                value={bPaid}
                onChange={(e) => setBPaid(e.target.value)}
                placeholder="Amount Paid (₦)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                min={0}
                value={bUnits}
                onChange={(e) => setBUnits(e.target.value)}
                placeholder="Units Billed (kWh, opt)"
                className={INPUT_CLASS}
              />
              <input
                type="text"
                value={bRef}
                onChange={(e) => setBRef(e.target.value)}
                placeholder="Receipt / Token Ref"
                className={INPUT_CLASS}
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold">
              Save Bill
            </button>
          </form>

          {/* Log Outage */}
          <form
            onSubmit={handleLogOutage}
            className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
          >
            <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
              <PowerOff className="w-4 h-4 text-red-600" /> Record Power Outage
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase text-ink-muted">Started At</label>
                <input
                  type="datetime-local"
                  required
                  value={oStart}
                  onChange={(e) => setOStart(e.target.value)}
                  className={`w-full ${INPUT_CLASS}`}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold uppercase text-ink-muted">Restored At (opt)</label>
                <input
                  type="datetime-local"
                  value={oEnd}
                  onChange={(e) => setOEnd(e.target.value)}
                  className={`w-full ${INPUT_CLASS}`}
                />
              </div>
              <input
                type="text"
                value={oNotes}
                onChange={(e) => setONotes(e.target.value)}
                placeholder="Outage notes..."
                className={`sm:col-span-2 ${INPUT_CLASS}`}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-ink-primary">
              <input
                type="checkbox"
                checked={oGenUsed}
                onChange={(e) => setOGenUsed(e.target.checked)}
              />
              <span>Backup generator was used during outage</span>
            </label>
            <div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold">
                Log Outage
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Meter Readings Table */}
      <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border font-serif text-base font-semibold text-ink-primary">
          Electricity Meter Readings
        </div>
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading readings...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px]">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Meter &amp; Branch</th>
                  <th className="px-5 py-3">Reading (kWh)</th>
                  <th className="px-5 py-3">Units Used</th>
                  <th className="px-5 py-3">Rate</th>
                  <th className="px-5 py-3 text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {(data?.readings ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-ink-muted">
                      No electricity readings recorded yet.
                    </td>
                  </tr>
                ) : (
                  data!.readings.map((r) => (
                    <tr key={r.id}>
                      <td className="px-5 py-3 text-ink-muted whitespace-nowrap">
                        {new Date(r.readingDate).toLocaleString()}
                      </td>
                      <td className="px-5 py-3">
                        <div className="font-semibold text-ink-primary">
                          {r.meter.name}
                          {r.isAbnormal && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[9px] font-bold">
                              <AlertTriangle className="w-2.5 h-2.5" /> HIGH
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-ink-muted">
                          {r.branch.name} · By {r.recordedBy.fullName}
                        </div>
                      </td>
                      <td className="px-5 py-3 tabular-nums">
                        {r.previousReadingKwh} → {r.currentReadingKwh}
                      </td>
                      <td className="px-5 py-3 font-bold tabular-nums">{r.unitsConsumedKwh} kWh</td>
                      <td className="px-5 py-3 tabular-nums text-ink-muted">
                        {formatNaira(r.tariffPerKwh)}/kWh
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-[#144537] dark:text-[#8DD3BC]">
                        {formatNaira(r.estimatedCost)}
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
