'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Fuel, Gauge, Loader2, Plus, Truck } from 'lucide-react';
import { Branch } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchPublicBranches } from '@/lib/api';
import {
  createDieselGenerator,
  createDieselTank,
  DieselOverviewResponse,
  fetchDieselOverview,
  recordDieselConsumption,
  recordDieselDipReading,
  recordDieselPurchase,
} from '@/lib/ops-api';
import { formatNaira } from '@/lib/utils';

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] transition';

export default function DieselDashboardPage() {
  const { staffProfile } = useAuth();
  const isCorporate =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';
  const canWrite = ['super_admin', 'branch_manager', 'utilities_manager'].includes(
    staffProfile?.role || ''
  );

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>('ALL');
  const [period, setPeriod] = useState<'all' | 'daily' | 'weekly' | 'monthly'>('all');
  const [data, setData] = useState<DieselOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Tank & Generator setup
  const [tankName, setTankName] = useState('');
  const [tankCap, setTankCap] = useState('5000');
  const [tankOpen, setTankOpen] = useState('0');
  const [tankAlert, setTankAlert] = useState('500');
  const [tankSensor, setTankSensor] = useState('');

  const [genName, setGenName] = useState('');
  const [genKva, setGenKva] = useState('250');
  const [genExpectedLph, setGenExpectedLph] = useState('35');

  // Purchase Form
  const [pTankId, setPTankId] = useState('');
  const [pQty, setPQty] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pSupplier, setPSupplier] = useState('');
  const [pInvoice, setPInvoice] = useState('');

  // Consumption Form
  const [cTankId, setCTankId] = useState('');
  const [cGenId, setCGenId] = useState('');
  const [cQty, setCQty] = useState('');
  const [cHours, setCHours] = useState('');
  const [cMeterBefore, setCMeterBefore] = useState('');
  const [cMeterAfter, setCMeterAfter] = useState('');

  // Dip Reading Form
  const [dipTankId, setDipTankId] = useState('');
  const [dipLitres, setDipLitres] = useState('');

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
      const res = await fetchDieselOverview({
        branchId: effectiveBranchId,
        period: period === 'all' ? undefined : period,
      });
      setData(res);
      if (!pTankId && res.tanks[0]) setPTankId(res.tanks[0].id);
      if (!cTankId && res.tanks[0]) setCTankId(res.tanks[0].id);
      if (!dipTankId && res.tanks[0]) setDipTankId(res.tanks[0].id);
      if (!cGenId && res.generators[0]) setCGenId(res.generators[0].id);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not load diesel data.' });
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, period, pTankId, cTankId, dipTankId, cGenId]);

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  const handleCreateTank = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createDieselTank({
        branchId: writeBranchId,
        name: tankName.trim(),
        capacityLitres: Number(tankCap),
        openingBalanceLitres: Number(tankOpen) || 0,
        lowLevelThresholdLitres: Number(tankAlert) || 500,
        sensorDeviceId: tankSensor.trim() || undefined,
      });
      setTankName('');
      setTankSensor('');
      setFeedback({ type: 'ok', text: 'Diesel storage tank added.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add tank.' });
    }
  };

  const handleCreateGen = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createDieselGenerator({
        branchId: writeBranchId,
        name: genName.trim(),
        ratedCapacityKva: genKva ? Number(genKva) : undefined,
        expectedLitresPerHour: genExpectedLph ? Number(genExpectedLph) : undefined,
      });
      setGenName('');
      setFeedback({ type: 'ok', text: 'Generator registered.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add generator.' });
    }
  };

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordDieselPurchase({
        branchId: writeBranchId,
        tankId: pTankId,
        quantityLitres: Number(pQty),
        pricePerLitre: Number(pPrice),
        supplierName: pSupplier.trim(),
        invoiceNumber: pInvoice.trim() || undefined,
      });
      setPQty('');
      setPPrice('');
      setPSupplier('');
      setPInvoice('');
      setFeedback({ type: 'ok', text: 'Diesel purchase recorded and tank balance updated.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not record purchase.' });
    }
  };

  const handleConsumption = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordDieselConsumption({
        branchId: writeBranchId,
        tankId: cTankId,
        generatorId: cGenId || null,
        quantityLitres: Number(cQty),
        runningHours: cHours ? Number(cHours) : undefined,
        meterReadingBefore: cMeterBefore ? Number(cMeterBefore) : undefined,
        meterReadingAfter: cMeterAfter ? Number(cMeterAfter) : undefined,
      });
      setCQty('');
      setCHours('');
      setCMeterBefore('');
      setCMeterAfter('');
      setFeedback({ type: 'ok', text: 'Generator diesel consumption logged and closing balance updated.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not log consumption.' });
    }
  };

  const handleDip = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordDieselDipReading({
        branchId: writeBranchId,
        tankId: dipTankId,
        measuredLitres: Number(dipLitres),
      });
      setDipLitres('');
      setFeedback({ type: 'ok', text: 'Tank dip-level reading recorded.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not record dip reading.' });
    }
  };

  const branchTanks = (data?.tanks ?? []).filter((t) => !writeBranchId || t.branchId === writeBranchId);
  const branchGens = (data?.generators ?? []).filter((g) => !writeBranchId || g.branchId === writeBranchId);

  return (
    <DashboardShell
      title="Diesel Management"
      subtitle="Diesel tanks, purchases, generator consumption, running hours & balance tracking"
      allowedRoles={[
        'super_admin',
        'corporate_viewer',
        'branch_manager',
        'utilities_manager',
        'maintenance_supervisor',
        'accounts',
      ]}
    >
      {/* Filters */}
      <div className="bg-surface-card rounded-2xl border border-surface-border px-5 py-3.5 shadow-luxury flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(['all', 'daily', 'weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                period === p
                  ? 'bg-[#0D3127] text-white'
                  : 'bg-surface-canvas border border-surface-border text-ink-muted'
              }`}
            >
              {p === 'all' ? 'All Time' : p}
            </button>
          ))}
        </div>

        {isCorporate && branches.length > 0 && (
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
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-gradient-to-br from-[#08211A] to-[#144537] text-white rounded-2xl p-5 shadow-luxury border border-[#C5A059]/40">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[#E5C98B] font-semibold">
            Current Diesel Stock
          </div>
          <div className="font-serif text-2xl font-semibold mt-1.5 tabular-nums">
            {data?.summary.totalBalanceLitres ?? 0} L
          </div>
          <div className="text-[11px] text-white/70 mt-0.5">
            Capacity: {data?.summary.totalCapacityLitres ?? 0} L
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Purchased
          </div>
          <div className="font-serif text-xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {data?.summary.totalPurchasedLitres ?? 0} L
          </div>
          <div className="text-[11px] text-ink-muted">
            {formatNaira(data?.summary.totalPurchaseSpend ?? 0)}
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Generator Used
          </div>
          <div className="font-serif text-xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {data?.summary.totalConsumedLitres ?? 0} L
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Running Hours
          </div>
          <div className="font-serif text-xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {data?.summary.totalRunningHours ?? 0} hrs
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-red-700 font-semibold">
            Abnormal Alerts
          </div>
          <div className="font-serif text-xl font-semibold text-red-700 mt-1.5 tabular-nums">
            {data?.summary.abnormalCount ?? 0}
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

      {/* Storage Tanks Visual Cards */}
      {(data?.tanks ?? []).length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data!.tanks.map((t) => {
            const pct = Math.min(100, Math.round((t.currentBalanceLitres / Math.max(1, t.capacityLitres)) * 100));
            return (
              <div
                key={t.id}
                className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-serif text-base font-semibold text-ink-primary">{t.name}</div>
                    <div className="text-[11px] text-ink-muted">{t.branch.name}</div>
                  </div>
                  {t.isLowLevel && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
                      <AlertTriangle className="w-3 h-3" /> Low Fuel
                    </span>
                  )}
                </div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-serif text-xl font-bold text-[#144537] dark:text-[#8DD3BC] tabular-nums">
                    {t.currentBalanceLitres} L
                  </span>
                  <span className="text-ink-muted tabular-nums">
                    of {t.capacityLitres} L ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-border overflow-hidden">
                  <div
                    className={`h-full rounded-full ${t.isLowLevel ? 'bg-red-600' : 'bg-[#0D3127]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-[10px] text-ink-muted flex justify-between">
                  <span>Alert below {t.lowLevelThresholdLitres} L</span>
                  <span>{t.sensorDeviceId ? `Sensor: ${t.sensorDeviceId}` : 'Manual dip ready'}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Forms */}
      {canWrite && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Purchase */}
          <form
            onSubmit={handlePurchase}
            className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
          >
            <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#134738]" /> Record Diesel Purchase
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select required value={pTankId} onChange={(e) => setPTankId(e.target.value)} className={INPUT_CLASS}>
                {branchTanks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.currentBalanceLitres} L)
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={pSupplier}
                onChange={(e) => setPSupplier(e.target.value)}
                placeholder="Supplier Name"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                step="0.01"
                required
                min={1}
                value={pQty}
                onChange={(e) => setPQty(e.target.value)}
                placeholder="Litres Purchased"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                step="0.01"
                required
                min={0}
                value={pPrice}
                onChange={(e) => setPPrice(e.target.value)}
                placeholder="Price per Litre (₦)"
                className={INPUT_CLASS}
              />
              <input
                type="text"
                value={pInvoice}
                onChange={(e) => setPInvoice(e.target.value)}
                placeholder="Invoice Number (optional)"
                className={`sm:col-span-2 ${INPUT_CLASS}`}
              />
            </div>
            <button
              type="submit"
              disabled={!pTankId}
              className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold disabled:opacity-50"
            >
              Save Diesel Purchase
            </button>
          </form>

          {/* Consumption */}
          <form
            onSubmit={handleConsumption}
            className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
          >
            <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
              <Fuel className="w-4 h-4 text-[#B8924A]" /> Record Generator Diesel Consumption
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select required value={cTankId} onChange={(e) => setCTankId(e.target.value)} className={INPUT_CLASS}>
                {branchTanks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.currentBalanceLitres} L)
                  </option>
                ))}
              </select>
              <select value={cGenId} onChange={(e) => setCGenId(e.target.value)} className={INPUT_CLASS}>
                <option value="">Generator (optional)</option>
                {branchGens.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.ratedCapacityKva ?? '-'} kVA)
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                required
                min={0.1}
                value={cQty}
                onChange={(e) => setCQty(e.target.value)}
                placeholder="Litres Issued / Consumed"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                step="0.1"
                min={0}
                value={cHours}
                onChange={(e) => setCHours(e.target.value)}
                placeholder="Generator Running Hours"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                step="0.1"
                min={0}
                value={cMeterBefore}
                onChange={(e) => setCMeterBefore(e.target.value)}
                placeholder="Meter Hours Before (opt)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                step="0.1"
                min={0}
                value={cMeterAfter}
                onChange={(e) => setCMeterAfter(e.target.value)}
                placeholder="Meter Hours After (opt)"
                className={INPUT_CLASS}
              />
            </div>
            <button
              type="submit"
              disabled={!cTankId}
              className="px-4 py-2 rounded-xl bg-[#B8924A] text-white text-xs font-semibold disabled:opacity-50"
            >
              Record Consumption
            </button>
          </form>

          {/* Add Tank & Dip Reading */}
          <form
            onSubmit={handleCreateTank}
            className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
          >
            <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#134738]" /> Add Storage Tank
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={tankName}
                onChange={(e) => setTankName(e.target.value)}
                placeholder="Tank Name (e.g. Main Tank 1)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                required
                min={100}
                value={tankCap}
                onChange={(e) => setTankCap(e.target.value)}
                placeholder="Capacity (Litres)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                min={0}
                value={tankOpen}
                onChange={(e) => setTankOpen(e.target.value)}
                placeholder="Opening Balance (L)"
                className={INPUT_CLASS}
              />
              <input
                type="number"
                min={0}
                value={tankAlert}
                onChange={(e) => setTankAlert(e.target.value)}
                placeholder="Low-Level Alert (L)"
                className={INPUT_CLASS}
              />
              <input
                type="text"
                value={tankSensor}
                onChange={(e) => setTankSensor(e.target.value)}
                placeholder="Future Fuel Sensor Device ID (optional)"
                className={`sm:col-span-2 ${INPUT_CLASS}`}
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold">
              Add Tank
            </button>
          </form>

          {/* Add Generator & Manual Dip */}
          <div className="space-y-4">
            <form
              onSubmit={handleCreateGen}
              className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
            >
              <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[#134738]" /> Register Generator
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={genName}
                  onChange={(e) => setGenName(e.target.value)}
                  placeholder="Generator Name (e.g. Perkins 250kVA)"
                  className={INPUT_CLASS}
                />
                <input
                  type="number"
                  min={1}
                  value={genKva}
                  onChange={(e) => setGenKva(e.target.value)}
                  placeholder="kVA Rating"
                  className={INPUT_CLASS}
                />
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  value={genExpectedLph}
                  onChange={(e) => setGenExpectedLph(e.target.value)}
                  placeholder="Expected L/hr"
                  className={INPUT_CLASS}
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold">
                Add Generator
              </button>
            </form>

            {branchTanks.length > 0 && (
              <form
                onSubmit={handleDip}
                className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-2.5"
              >
                <div className="text-xs font-bold text-ink-primary">Manual Tank Dip-Level Check</div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={dipTankId}
                    onChange={(e) => setDipTankId(e.target.value)}
                    className={`flex-1 ${INPUT_CLASS}`}
                  >
                    {branchTanks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    required
                    min={0}
                    value={dipLitres}
                    onChange={(e) => setDipLitres(e.target.value)}
                    placeholder="Measured Litres"
                    className={`w-36 ${INPUT_CLASS}`}
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl border border-[#1B5A48] text-[#134738] dark:text-[#8DD3BC] text-xs font-semibold"
                  >
                    Log Dip
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Diesel Transactions History */}
      <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border font-serif text-base font-semibold text-ink-primary">
          Diesel Ledger (Opening → Transaction → Closing Balance)
        </div>
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading diesel ledger...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px]">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Tank / Gen</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Opening</th>
                  <th className="px-5 py-3">Qty</th>
                  <th className="px-5 py-3">Closing</th>
                  <th className="px-5 py-3">Details / Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {(data?.transactions ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-ink-muted">
                      No diesel transactions logged yet.
                    </td>
                  </tr>
                ) : (
                  data!.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-5 py-3 text-ink-muted whitespace-nowrap">
                        {new Date(tx.recordedAt).toLocaleString()}
                      </td>
                      <td className="px-5 py-3">
                        <div className="font-semibold text-ink-primary">{tx.tank.name}</div>
                        <div className="text-[10px] text-ink-muted">
                          {tx.branch.name}
                          {tx.generator ? ` · ${tx.generator.name}` : ''}
                        </div>
                      </td>
                      <td className="px-5 py-3 font-semibold text-[11px]">
                        {tx.transactionType}
                        {tx.isAbnormal && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[9px] font-bold">
                            ABNORMAL
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 tabular-nums">{tx.openingBalance} L</td>
                      <td className="px-5 py-3 tabular-nums font-bold">{tx.quantityLitres} L</td>
                      <td className="px-5 py-3 tabular-nums font-semibold text-[#144537] dark:text-[#8DD3BC]">
                        {tx.closingBalance} L
                      </td>
                      <td className="px-5 py-3 text-ink-muted">
                        {tx.supplierName ? `${tx.supplierName} (${formatNaira(tx.totalCost)}) · ` : ''}
                        {tx.runningHours ? `${tx.runningHours} hrs · ` : ''}
                        {tx.abnormalNote ? `${tx.abnormalNote} · ` : ''}
                        By {tx.recordedBy.fullName}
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
