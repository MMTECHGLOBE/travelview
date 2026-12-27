'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Loader2,
  Package,
  Plus,
  ShieldAlert,
  Trash2,
  Truck,
} from 'lucide-react';
import { Branch } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchPublicBranches } from '@/lib/api';
import {
  createKitchenMenuItem,
  createStoreCategory,
  createStoreItem,
  createStoreSupplier,
  fetchStoreOverview,
  recordStoreIssue,
  recordStoreStockIn,
  requestStockAdjustment,
  reviewStockAdjustment,
  StoreOverviewResponse,
  updateMenuItemRecipe,
} from '@/lib/ops-api';
import { formatNaira } from '@/lib/utils';

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] transition';

const UNIT_OPTIONS = ['kg', 'g', 'L', 'ml', 'pcs', 'cartons', 'bags', 'packs', 'bottles'];

export default function StoreDashboardPage() {
  const { staffProfile } = useAuth();
  const isCorporate =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';
  const canWrite = ['super_admin', 'branch_manager', 'store_manager', 'procurement'].includes(
    staffProfile?.role || ''
  );
  const canManageRecipes = ['super_admin', 'branch_manager', 'store_manager'].includes(
    staffProfile?.role || ''
  );
  const canApprove = ['super_admin', 'branch_manager'].includes(staffProfile?.role || '');

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>('ALL');
  const [tab, setTab] = useState<
    'inventory' | 'recipes' | 'deductions' | 'movements' | 'suppliers' | 'adjustments' | 'audit'
  >('inventory');
  const [data, setData] = useState<StoreOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Menu Recipe Setup State (Store Manager owned)
  const [newDishName, setNewDishName] = useState('');
  const [newDishCategory, setNewDishCategory] = useState('Main Course');
  const [newDishPrice, setNewDishPrice] = useState('');
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [recipeRows, setRecipeRows] = useState<
    Array<{ inventoryItemId: string; quantity: string; unit: string }>
  >([]);
  const [previewPlates, setPreviewPlates] = useState<number>(1);
  const [savingRecipe, setSavingRecipe] = useState(false);

  // Add Item Form
  const [itemName, setItemName] = useState('');
  const [itemCategoryId, setItemCategoryId] = useState('');
  const [itemUnit, setItemUnit] = useState('kg');
  const [itemMinStock, setItemMinStock] = useState('5');
  const [itemUnitCost, setItemUnitCost] = useState('0');
  const [itemOpeningStock, setItemOpeningStock] = useState('0');
  const [newCategoryName, setNewCategoryName] = useState('');

  // Stock In Form
  const [inItemId, setInItemId] = useState('');
  const [inQty, setInQty] = useState('');
  const [inUnit, setInUnit] = useState('');
  const [inCost, setInCost] = useState('');
  const [inSupplierId, setInSupplierId] = useState('');
  const [inReason, setInReason] = useState('New stock received');

  // Stock Issue / Damage / Reconciliation Form
  const [outItemId, setOutItemId] = useState('');
  const [outType, setOutType] = useState<
    'DEPARTMENT_ISSUE' | 'MAINTENANCE_ISSUE' | 'DAMAGED' | 'EXPIRED' | 'WASTAGE' | 'RECONCILIATION'
  >('DEPARTMENT_ISSUE');
  const [outQty, setOutQty] = useState('');
  const [outUnit, setOutUnit] = useState('');
  const [outDept, setOutDept] = useState('Kitchen');
  const [outReason, setOutReason] = useState('');
  const [reconDir, setReconDir] = useState<'ADD' | 'DEDUCT'>('DEDUCT');

  // Supplier Form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');

  // Exceptional Adjustment Request
  const [adjItemId, setAdjItemId] = useState('');
  const [adjChange, setAdjChange] = useState('');
  const [adjReason, setAdjReason] = useState('');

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
      const res = await fetchStoreOverview(effectiveBranchId);
      setData(res);
      if (!itemCategoryId && res.categories[0]) setItemCategoryId(res.categories[0].id);
      if (!inItemId && res.items[0]) {
        setInItemId(res.items[0].id);
        setInUnit(res.items[0].unit);
      }
      if (!outItemId && res.items[0]) {
        setOutItemId(res.items[0].id);
        setOutUnit(res.items[0].unit);
      }
      if (!adjItemId && res.items[0]) setAdjItemId(res.items[0].id);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not load store data.' });
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, itemCategoryId, inItemId, outItemId, adjItemId]);

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createStoreItem({
        branchId: writeBranchId,
        categoryId: itemCategoryId,
        name: itemName.trim(),
        unit: itemUnit,
        minStockLevel: Number(itemMinStock) || 0,
        unitCost: Number(itemUnitCost) || 0,
        openingStock: Number(itemOpeningStock) || 0,
      });
      setItemName('');
      setItemOpeningStock('0');
      setFeedback({ type: 'ok', text: 'Store item added successfully.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add item.' });
    }
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    setFeedback(null);
    try {
      await createStoreCategory({ branchId: writeBranchId, name: newCategoryName.trim() });
      setNewCategoryName('');
      setFeedback({ type: 'ok', text: 'Store category added.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add category.' });
    }
  };

  const handleStockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordStoreStockIn({
        branchId: writeBranchId,
        itemId: inItemId,
        quantity: Number(inQty),
        unit: inUnit || undefined,
        unitCost: inCost !== '' ? Number(inCost) : undefined,
        supplierId: inSupplierId || null,
        reason: inReason.trim() || 'Incoming stock purchase',
      });
      setInQty('');
      setInCost('');
      setFeedback({ type: 'ok', text: 'Incoming stock recorded and balance updated.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not record stock in.' });
    }
  };

  const handleStockOut = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordStoreIssue({
        branchId: writeBranchId,
        itemId: outItemId,
        transactionType: outType,
        quantity: Number(outQty),
        unit: outUnit || undefined,
        departmentName: outType === 'DEPARTMENT_ISSUE' ? outDept : undefined,
        reason: outReason.trim(),
        reconciliationDirection: outType === 'RECONCILIATION' ? reconDir : undefined,
      });
      setOutQty('');
      setOutReason('');
      setFeedback({ type: 'ok', text: 'Stock movement recorded with full transaction log.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not record movement.' });
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createStoreSupplier({
        branchId: writeBranchId,
        name: supName.trim(),
        phone: supPhone.trim() || undefined,
        email: supEmail.trim() || undefined,
        address: supAddress.trim() || undefined,
      });
      setSupName('');
      setSupPhone('');
      setSupEmail('');
      setSupAddress('');
      setFeedback({ type: 'ok', text: 'Supplier added.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add supplier.' });
    }
  };

  const handleRequestAdj = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await requestStockAdjustment({
        branchId: writeBranchId,
        itemId: adjItemId,
        requestedQuantityChange: Number(adjChange),
        reason: adjReason.trim(),
      });
      setAdjChange('');
      setAdjReason('');
      setFeedback({ type: 'ok', text: 'Exceptional stock adjustment submitted for manager approval.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not submit adjustment.' });
    }
  };

  const handleReviewAdj = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setFeedback(null);
    try {
      await reviewStockAdjustment(id, { decision });
      setFeedback({ type: 'ok', text: `Adjustment ${decision.toLowerCase()}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not review adjustment.' });
    }
  };

  const handleAddMenuDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDishName.trim()) return;
    setFeedback(null);
    try {
      await createKitchenMenuItem({
        branchId: writeBranchId || undefined,
        name: newDishName.trim(),
        category: newDishCategory.trim() || 'Main Course',
        price: Number(newDishPrice) || 0,
      });
      setNewDishName('');
      setNewDishPrice('');
      setFeedback({
        type: 'ok',
        text: 'Menu item added! You can now configure its ingredients per plate below.',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not create menu item.',
      });
    }
  };

  const openRecipeEditor = (menuItem: StoreOverviewResponse['menuItems'][number]) => {
    const itemsForMenuBranch = (data?.items ?? []).filter(
      (i) => i.branchId === menuItem.branchId
    );
    setEditingMenuId(menuItem.id);
    if (menuItem.recipeIngredients.length > 0) {
      setRecipeRows(
        menuItem.recipeIngredients.map((ri) => ({
          inventoryItemId: ri.inventoryItemId,
          quantity: String(ri.quantity),
          unit: ri.unit,
        }))
      );
    } else {
      setRecipeRows([
        {
          inventoryItemId: itemsForMenuBranch[0]?.id || '',
          quantity: '100',
          unit: itemsForMenuBranch[0]?.unit === 'kg' ? 'g' : itemsForMenuBranch[0]?.unit || 'g',
        },
      ]);
    }
  };

  const handleSaveRecipe = async () => {
    if (!editingMenuId) return;
    setSavingRecipe(true);
    setFeedback(null);
    try {
      const clean = recipeRows
        .filter((r) => r.inventoryItemId && Number(r.quantity) > 0 && r.unit.trim())
        .map((r) => ({
          inventoryItemId: r.inventoryItemId,
          quantity: Number(r.quantity),
          unit: r.unit.trim(),
        }));
      await updateMenuItemRecipe(editingMenuId, { ingredients: clean });
      setEditingMenuId(null);
      setFeedback({
        type: 'ok',
        text: 'Recipe saved! Required ingredients will now be automatically deducted from branch store stock whenever the kitchen accepts an order for this dish.',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save recipe ingredients.',
      });
    } finally {
      setSavingRecipe(false);
    }
  };

  const branchCategories = (data?.categories ?? []).filter(
    (c) => !writeBranchId || c.branchId === writeBranchId
  );
  const branchItems = (data?.items ?? []).filter(
    (i) => !writeBranchId || i.branchId === writeBranchId
  );

  return (
    <DashboardShell
      title="Store & Inventory"
      subtitle="Central hotel store, Menu Recipes & ingredient setup, automatic deductions, and stock control"
      allowedRoles={[
        'super_admin',
        'corporate_viewer',
        'branch_manager',
        'store_manager',
        'procurement',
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Store Items
          </div>
          <div className="font-serif text-2xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {data?.summary.totalItems ?? 0}
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-amber-700 font-semibold">
            Low Stock Alerts
          </div>
          <div className="font-serif text-2xl font-semibold text-amber-700 mt-1.5 tabular-nums">
            {data?.summary.lowStockCount ?? 0}
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Inventory Valuation
          </div>
          <div className="font-serif text-2xl font-semibold text-[#144537] dark:text-[#8DD3BC] mt-1.5 tabular-nums">
            {formatNaira(data?.summary.totalValuation ?? 0)}
          </div>
        </div>
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
            Pending Approvals
          </div>
          <div className="font-serif text-2xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {data?.summary.pendingAdjustmentsCount ?? 0}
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

      {/* Tabs */}
      <div className="bg-surface-card rounded-2xl border border-surface-border p-2 shadow-luxury inline-flex flex-wrap gap-1.5">
        {[
          { id: 'inventory' as const, label: `Stock Items (${data?.items.length ?? 0})`, icon: Package },
          {
            id: 'recipes' as const,
            label: `Menu Recipes (${data?.menuItems?.length ?? 0})`,
            icon: BookOpen,
          },
          {
            id: 'deductions' as const,
            label: `Auto Deductions (${data?.autoDeductions?.length ?? 0})`,
            icon: History,
          },
          { id: 'movements' as const, label: `Stock Movements (${data?.transactions.length ?? 0})`, icon: ArrowUpCircle },
          { id: 'suppliers' as const, label: `Suppliers (${data?.suppliers.length ?? 0})`, icon: Truck },
          { id: 'adjustments' as const, label: `Approvals (${data?.adjustments.length ?? 0})`, icon: ShieldAlert },
          { id: 'audit' as const, label: `Audit Logs (${data?.auditLogs?.length ?? 0})`, icon: FileText },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-[#0D3127] text-white shadow-sm'
                  : 'text-ink-muted hover:bg-surface-canvas hover:text-ink-primary'
              }`}
            >
              <Icon className={`w-4 h-4 ${tab === t.id ? 'text-[#E5C98B]' : ''}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-5 h-5 animate-spin text-[#1B5A48]" /> Loading store inventory...
        </div>
      ) : tab === 'inventory' ? (
        <div className="space-y-6">
          {canWrite && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Stock In */}
              <form
                onSubmit={handleStockIn}
                className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
              >
                <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
                  <ArrowDownCircle className="w-4 h-4 text-[#134738]" /> Receive Incoming Stock
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    required
                    value={inItemId}
                    onChange={(e) => {
                      setInItemId(e.target.value);
                      const f = branchItems.find((i) => i.id === e.target.value);
                      if (f) setInUnit(f.unit);
                    }}
                    className={INPUT_CLASS}
                  >
                    {branchItems.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Current: {i.currentStock} {i.unit})
                      </option>
                    ))}
                  </select>
                  <select
                    value={inSupplierId}
                    onChange={(e) => setInSupplierId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Supplier (optional)</option>
                    {(data?.suppliers ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.001"
                    required
                    min={0.001}
                    value={inQty}
                    onChange={(e) => setInQty(e.target.value)}
                    placeholder="Quantity Received"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="text"
                    value={inUnit}
                    onChange={(e) => setInUnit(e.target.value)}
                    placeholder="Unit (auto-converts kg/g, L/ml)"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="number"
                    min={0}
                    value={inCost}
                    onChange={(e) => setInCost(e.target.value)}
                    placeholder="Unit Purchase Price (₦)"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="text"
                    value={inReason}
                    onChange={(e) => setInReason(e.target.value)}
                    placeholder="Delivery note / invoice"
                    className={INPUT_CLASS}
                  />
                </div>
                <button
                  type="submit"
                  disabled={!inItemId}
                  className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50"
                >
                  Record Stock In
                </button>
              </form>

              {/* Stock Out / Issue / Damage / Reconciliation */}
              <form
                onSubmit={handleStockOut}
                className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
              >
                <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
                  <ArrowUpCircle className="w-4 h-4 text-[#B8924A]" /> Issue Stock / Damage / Reconciliation
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    required
                    value={outItemId}
                    onChange={(e) => {
                      setOutItemId(e.target.value);
                      const f = branchItems.find((i) => i.id === e.target.value);
                      if (f) setOutUnit(f.unit);
                    }}
                    className={INPUT_CLASS}
                  >
                    {branchItems.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.currentStock} {i.unit})
                      </option>
                    ))}
                  </select>
                  <select
                    value={outType}
                    onChange={(e) => setOutType(e.target.value as typeof outType)}
                    className={INPUT_CLASS}
                  >
                    <option value="DEPARTMENT_ISSUE">Issue to Department</option>
                    <option value="MAINTENANCE_ISSUE">Issue to Maintenance</option>
                    <option value="DAMAGED">Damaged Goods</option>
                    <option value="EXPIRED">Expired Goods</option>
                    <option value="WASTAGE">Wastage</option>
                    <option value="RECONCILIATION">Physical Reconciliation</option>
                  </select>
                  <input
                    type="number"
                    step="0.001"
                    required
                    min={0.001}
                    value={outQty}
                    onChange={(e) => setOutQty(e.target.value)}
                    placeholder="Quantity"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="text"
                    value={outUnit}
                    onChange={(e) => setOutUnit(e.target.value)}
                    placeholder="Unit (kg/g/L/ml/pcs)"
                    className={INPUT_CLASS}
                  />
                  {outType === 'DEPARTMENT_ISSUE' && (
                    <input
                      type="text"
                      value={outDept}
                      onChange={(e) => setOutDept(e.target.value)}
                      placeholder="Department (e.g. Housekeeping)"
                      className={INPUT_CLASS}
                    />
                  )}
                  {outType === 'RECONCILIATION' && (
                    <select
                      value={reconDir}
                      onChange={(e) => setReconDir(e.target.value as 'ADD' | 'DEDUCT')}
                      className={INPUT_CLASS}
                    >
                      <option value="DEDUCT">Count is Lower (Deduct)</option>
                      <option value="ADD">Count is Higher (Add)</option>
                    </select>
                  )}
                  <input
                    type="text"
                    required
                    value={outReason}
                    onChange={(e) => setOutReason(e.target.value)}
                    placeholder="Reason (required)"
                    className={`sm:col-span-2 ${INPUT_CLASS}`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={!outItemId}
                  className="px-4 py-2 rounded-xl bg-[#B8924A] text-white text-xs font-semibold hover:bg-[#9E7B3B] disabled:opacity-50"
                >
                  Save Stock Movement
                </button>
              </form>
            </div>
          )}

          {/* Add New Inventory Item */}
          {canWrite && (
            <form
              onSubmit={handleCreateItem}
              className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-base font-semibold text-ink-primary flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#134738]" /> Add New Store Item
                </h2>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="New custom category..."
                    className="px-3 py-1.5 rounded-lg border border-surface-border bg-surface-canvas text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="px-3 py-1.5 rounded-lg border border-[#1B5A48] text-[#134738] dark:text-[#8DD3BC] text-xs font-semibold"
                  >
                    + Category
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Item Name (e.g. Rice)"
                  className={INPUT_CLASS}
                />
                <select
                  required
                  value={itemCategoryId}
                  onChange={(e) => setItemCategoryId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {branchCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={itemUnit}
                  onChange={(e) => setItemUnit(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.001"
                  min={0}
                  value={itemOpeningStock}
                  onChange={(e) => setItemOpeningStock(e.target.value)}
                  placeholder="Opening Stock"
                  className={INPUT_CLASS}
                />
                <input
                  type="number"
                  step="0.001"
                  min={0}
                  value={itemMinStock}
                  onChange={(e) => setItemMinStock(e.target.value)}
                  placeholder="Min Alert Level"
                  className={INPUT_CLASS}
                />
                <input
                  type="number"
                  min={0}
                  value={itemUnitCost}
                  onChange={(e) => setItemUnitCost(e.target.value)}
                  placeholder="Unit Price (₦)"
                  className={INPUT_CLASS}
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537]"
              >
                Add Store Item
              </button>
            </form>
          )}

          {/* Inventory Table */}
          <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
            <div className="px-6 py-4 border-b border-surface-border font-serif text-base font-semibold text-ink-primary">
              Current Store Inventory
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px]">
                  <tr>
                    <th className="px-5 py-3">Item</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Branch</th>
                    <th className="px-5 py-3">Available</th>
                    <th className="px-5 py-3">Min Level</th>
                    <th className="px-5 py-3 text-right">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {(data?.items ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-ink-muted">
                        No store items added yet.
                      </td>
                    </tr>
                  ) : (
                    data!.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-3 font-semibold text-ink-primary">
                          <div className="flex items-center gap-2">
                            <span>{item.name}</span>
                            {item.isLowStock && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3" /> Low Stock
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3 text-ink-muted">{item.category.name}</td>
                        <td className="px-5 py-3 text-ink-muted">{item.branch.name}</td>
                        <td className="px-5 py-3 font-bold tabular-nums text-ink-primary">
                          {item.currentStock} {item.unit}
                        </td>
                        <td className="px-5 py-3 tabular-nums text-ink-muted">
                          {item.minStockLevel} {item.unit}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold tabular-nums text-[#144537] dark:text-[#8DD3BC]">
                          {formatNaira(item.totalValue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : tab === 'recipes' ? (
        <div className="space-y-6">
          <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Menu Recipes &amp; Ingredient Setup
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Configure exact store ingredients required for <strong>1 plate</strong> of each menu dish. When Kitchen accepts a waiter&apos;s order, ingredients are deducted automatically in the background.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-ink-muted font-medium">Preview for:</span>
              {[1, 5, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPreviewPlates(n)}
                  className={`px-3 py-1.5 rounded-lg font-semibold border transition ${
                    previewPlates === n
                      ? 'bg-[#0D3127] text-white border-[#0D3127]'
                      : 'bg-surface-canvas text-ink-muted border-surface-border'
                  }`}
                >
                  {n} {n === 1 ? 'Plate' : 'Plates'}
                </button>
              ))}
            </div>
          </div>

          {canManageRecipes && (
            <form
              onSubmit={handleAddMenuDish}
              className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Add Menu Item (if not yet listed)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  required
                  value={newDishName}
                  onChange={(e) => setNewDishName(e.target.value)}
                  placeholder="Dish Name (e.g. Rice and Chicken)"
                  className={INPUT_CLASS}
                />
                <input
                  type="text"
                  required
                  value={newDishCategory}
                  onChange={(e) => setNewDishCategory(e.target.value)}
                  placeholder="Category (e.g. Main Course)"
                  className={INPUT_CLASS}
                />
                <input
                  type="number"
                  min={0}
                  required
                  value={newDishPrice}
                  onChange={(e) => setNewDishPrice(e.target.value)}
                  placeholder="Menu Price per Plate (₦)"
                  className={INPUT_CLASS}
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537]"
                >
                  <Plus className="w-3.5 h-3.5 text-[#E5C98B]" /> Add Menu Item
                </button>
              </div>
            </form>
          )}

          {(data?.menuItems ?? []).length === 0 ? (
            <div className="bg-surface-card rounded-2xl border border-surface-border p-10 text-center text-xs text-ink-muted shadow-luxury">
              No menu items found for the selected branch. Add a menu dish above to configure its recipe ingredients.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {(data?.menuItems ?? []).map((m) => {
                const itemsForMenuBranch = (data?.items ?? []).filter(
                  (i) => i.branchId === m.branchId
                );
                return (
                  <div
                    key={m.id}
                    className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-serif text-base font-semibold text-ink-primary">
                          {m.name}
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {m.category} · {m.branch.name} · {formatNaira(m.price)} / plate
                        </div>
                      </div>
                      {canManageRecipes && (
                        <button
                          type="button"
                          onClick={() => openRecipeEditor(m)}
                          className="px-3 py-1.5 rounded-lg border border-[#1B5A48] text-[#134738] dark:text-[#8DD3BC] text-xs font-semibold hover:bg-[#E9F3EF] transition"
                        >
                          {m.recipeIngredients.length > 0 ? 'Edit Recipe' : 'Setup Recipe'}
                        </button>
                      )}
                    </div>

                    {m.recipeIngredients.length === 0 ? (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                        No recipe ingredients configured yet — accepting orders for this dish will not deduct stock until ingredients are set.
                      </p>
                    ) : (
                      <div className="space-y-1.5 border-t border-surface-border pt-3">
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                          <span>Store Ingredient</span>
                          <span>
                            Required ({previewPlates} {previewPlates === 1 ? 'Plate' : 'Plates'}) · Store Balance
                          </span>
                        </div>
                        {m.recipeIngredients.map((ri) => {
                          const scaledQty = Math.round(ri.quantity * previewPlates * 1000) / 1000;
                          return (
                            <div
                              key={ri.id}
                              className="flex items-center justify-between text-xs py-1 border-b border-surface-border/50 last:border-0"
                            >
                              <span className="font-medium text-ink-primary">
                                {ri.inventoryItem.name}
                              </span>
                              <span className="tabular-nums text-ink-primary">
                                <strong>
                                  {scaledQty} {ri.unit}
                                </strong>
                                <span className="text-ink-muted">
                                  {' '}
                                  · Bal: {ri.inventoryItem.currentStock} {ri.inventoryItem.unit}
                                </span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {editingMenuId === m.id && (
                      <div className="pt-3 border-t border-surface-border space-y-3 bg-surface-canvas p-4 rounded-xl">
                        <div className="text-xs font-bold text-ink-primary">
                          Ingredients Required for 1 Plate of {m.name}
                        </div>
                        {itemsForMenuBranch.length === 0 ? (
                          <p className="text-xs text-red-700">
                            Please add store inventory items for {m.branch.name} first before configuring recipes.
                          </p>
                        ) : (
                          <>
                            {recipeRows.map((row, idx) => (
                              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                <select
                                  value={row.inventoryItemId}
                                  onChange={(e) => {
                                    const nextId = e.target.value;
                                    const found = itemsForMenuBranch.find((s) => s.id === nextId);
                                    setRecipeRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? {
                                              ...r,
                                              inventoryItemId: nextId,
                                              unit:
                                                found?.unit === 'kg'
                                                  ? 'g'
                                                  : found?.unit === 'L'
                                                  ? 'ml'
                                                  : found?.unit || r.unit,
                                            }
                                          : r
                                      )
                                    );
                                  }}
                                  className={`col-span-6 ${INPUT_CLASS}`}
                                >
                                  <option value="">Select store ingredient...</option>
                                  {itemsForMenuBranch.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.name} (Stock: {s.currentStock} {s.unit})
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  step="0.001"
                                  min={0.001}
                                  value={row.quantity}
                                  onChange={(e) =>
                                    setRecipeRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, quantity: e.target.value } : r
                                      )
                                    )
                                  }
                                  placeholder="Qty"
                                  className={`col-span-3 ${INPUT_CLASS}`}
                                />
                                <select
                                  value={row.unit}
                                  onChange={(e) =>
                                    setRecipeRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, unit: e.target.value } : r
                                      )
                                    )
                                  }
                                  className={`col-span-2 ${INPUT_CLASS}`}
                                >
                                  {UNIT_OPTIONS.map((u) => (
                                    <option key={u} value={u}>
                                      {u}
                                    </option>
                                  ))}
                                  <option value="piece">piece</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRecipeRows((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="col-span-1 p-2 text-red-600 hover:bg-red-50 rounded-lg"
                                  aria-label="Remove ingredient"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setRecipeRows((prev) => [
                                    ...prev,
                                    {
                                      inventoryItemId: itemsForMenuBranch[0]?.id || '',
                                      quantity: '100',
                                      unit:
                                        itemsForMenuBranch[0]?.unit === 'kg'
                                          ? 'g'
                                          : itemsForMenuBranch[0]?.unit || 'g',
                                    },
                                  ])
                                }
                                className="text-xs font-semibold text-[#134738] dark:text-[#8DD3BC] hover:underline"
                              >
                                + Add Ingredient Row
                              </button>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingMenuId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-surface-border text-xs text-ink-muted"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={savingRecipe}
                                  onClick={handleSaveRecipe}
                                  className="px-4 py-1.5 rounded-lg bg-[#0D3127] text-white text-xs font-semibold disabled:opacity-50"
                                >
                                  {savingRecipe ? 'Saving...' : 'Save Recipe'}
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'deductions' ? (
        <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
          <div className="px-6 py-4 border-b border-surface-border">
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              Automatic Order-Linked Ingredient Deductions
            </h2>
            <p className="text-[11px] text-ink-muted mt-0.5">
              Every accepted kitchen order automatically deducts recipe ingredients from the branch store and records a permanent trail here.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px]">
                <tr>
                  <th className="px-5 py-3">Date &amp; Time</th>
                  <th className="px-5 py-3">Order &amp; Branch</th>
                  <th className="px-5 py-3">Menu Item(s) Ordered</th>
                  <th className="px-5 py-3">Ingredient Deducted</th>
                  <th className="px-5 py-3">Balance</th>
                  <th className="px-5 py-3">Triggered By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {(data?.autoDeductions ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-ink-muted">
                      No automatic kitchen deductions yet. Configure a recipe under Menu Recipes and accept an order in the Kitchen Dashboard.
                    </td>
                  </tr>
                ) : (
                  data!.autoDeductions.map((d) => (
                    <tr key={d.id}>
                      <td className="px-5 py-3 text-[11px] text-ink-muted whitespace-nowrap">
                        {new Date(d.createdAt).toLocaleString()}
                      </td>
                      <td className="px-5 py-3">
                        <div className="font-mono font-bold text-ink-primary">
                          {d.kitchenOrder?.orderNumber || '—'}
                        </div>
                        <div className="text-[10px] text-ink-muted">{d.branch.name}</div>
                      </td>
                      <td className="px-5 py-3 text-ink-primary">
                        {d.kitchenOrder?.items && d.kitchenOrder.items.length > 0
                          ? d.kitchenOrder.items.map((it) => `${it.quantity}x ${it.itemName}`).join(', ')
                          : d.reason}
                      </td>
                      <td className="px-5 py-3">
                        <div className="font-semibold text-ink-primary">{d.item.name}</div>
                        <span
                          className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                            d.transactionType === 'KITCHEN_REVERSAL'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-[#E9F3EF] text-[#134738]'
                          }`}
                        >
                          {d.quantityChange > 0 ? `+${d.quantityChange}` : d.quantityChange} {d.unit}
                          {d.transactionType === 'KITCHEN_REVERSAL' ? ' (Reversed)' : ''}
                        </span>
                      </td>
                      <td className="px-5 py-3 tabular-nums text-ink-muted whitespace-nowrap">
                        {d.previousBalance} → {d.newBalance} {d.unit}
                      </td>
                      <td className="px-5 py-3 text-ink-muted">{d.performedBy.fullName}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'movements' ? (
        <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
          <div className="px-6 py-4 border-b border-surface-border font-serif text-base font-semibold text-ink-primary">
            Complete Stock Movement Ledger (Immutable)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px]">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Item &amp; Branch</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Change</th>
                  <th className="px-5 py-3">Balance</th>
                  <th className="px-5 py-3">Reason &amp; Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {(data?.transactions ?? []).map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-5 py-3 text-ink-muted whitespace-nowrap">
                      {new Date(tx.createdAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-3">
                      <div className="font-semibold text-ink-primary">{tx.item.name}</div>
                      <div className="text-[10px] text-ink-muted">{tx.branch.name}</div>
                    </td>
                    <td className="px-5 py-3 font-semibold text-[11px]">{tx.transactionType}</td>
                    <td
                      className={`px-5 py-3 font-bold tabular-nums ${
                        tx.quantityChange >= 0 ? 'text-[#134738]' : 'text-red-700'
                      }`}
                    >
                      {tx.quantityChange > 0 ? `+${tx.quantityChange}` : tx.quantityChange} {tx.unit}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-ink-muted">
                      {tx.previousBalance} → {tx.newBalance} {tx.unit}
                    </td>
                    <td className="px-5 py-3">
                      <div className="text-ink-primary">{tx.reason}</div>
                      <div className="text-[10px] text-ink-muted">
                        By {tx.performedBy.fullName}
                        {tx.kitchenOrder ? ` · Order ${tx.kitchenOrder.orderNumber}` : ''}
                        {tx.maintenanceRequest ? ` · Maint ${tx.maintenanceRequest.requestNumber}` : ''}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'suppliers' ? (
        <div className="space-y-5">
          {canWrite && (
            <form
              onSubmit={handleCreateSupplier}
              className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
            >
              <h2 className="font-serif text-base font-semibold text-ink-primary">Add Supplier</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Supplier Name"
                  className={INPUT_CLASS}
                />
                <input
                  type="tel"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="Phone Number"
                  className={INPUT_CLASS}
                />
                <input
                  type="email"
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className={INPUT_CLASS}
                />
                <input
                  type="text"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  placeholder="Address"
                  className={INPUT_CLASS}
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold"
              >
                Save Supplier
              </button>
            </form>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(data?.suppliers ?? []).map((s) => (
              <div
                key={s.id}
                className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-1.5"
              >
                <div className="font-serif text-base font-semibold text-ink-primary">{s.name}</div>
                <div className="text-xs text-ink-muted">{s.branch.name}</div>
                {s.phone && <div className="text-xs text-ink-primary">{s.phone}</div>}
                {s.email && <div className="text-xs text-ink-muted">{s.email}</div>}
                {s.address && <div className="text-[11px] text-ink-muted">{s.address}</div>}
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'adjustments' ? (
        <div className="space-y-5">
          {canWrite && (
            <form
              onSubmit={handleRequestAdj}
              className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury space-y-3"
            >
              <h2 className="font-serif text-base font-semibold text-ink-primary">
                Request Exceptional Stock Adjustment (Needs Manager Approval)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  required
                  value={adjItemId}
                  onChange={(e) => setAdjItemId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {branchItems.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.currentStock} {i.unit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={adjChange}
                  onChange={(e) => setAdjChange(e.target.value)}
                  placeholder="Change (+/- qty)"
                  className={INPUT_CLASS}
                />
                <input
                  type="text"
                  required
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Detailed reason for adjustment"
                  className={`sm:col-span-2 ${INPUT_CLASS}`}
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold"
              >
                Submit for Approval
              </button>
            </form>
          )}

          <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury divide-y divide-surface-border">
            {(data?.adjustments ?? []).length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No adjustment approval requests.
              </div>
            ) : (
              data!.adjustments.map((a) => (
                <div
                  key={a.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-ink-primary">
                      {a.item.name}: {a.requestedQuantityChange > 0 ? '+' : ''}
                      {a.requestedQuantityChange} {a.unit} ({a.status})
                    </div>
                    <div className="text-ink-muted">
                      {a.reason} · Requested by {a.requestedBy.fullName} ({a.branch.name})
                    </div>
                  </div>
                  {a.status === 'PENDING' && canApprove ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewAdj(a.id, 'APPROVED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D3127] text-white font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#E5C98B]" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewAdj(a.id, 'REJECTED')}
                        className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
                      <ClipboardCheck className="w-3.5 h-3.5" /> {a.status}
                    </span>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      ) : (
        <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
          <div className="px-6 py-4 border-b border-surface-border">
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              Store, Recipe &amp; Stock Adjustment Audit Logs
            </h2>
            <p className="text-[11px] text-ink-muted mt-0.5">
              Permanent, read-only record of recipe edits, stock movements, adjustments, and order-linked deductions.
            </p>
          </div>
          <div className="divide-y divide-surface-border text-xs">
            {(data?.auditLogs ?? []).length === 0 ? (
              <div className="p-8 text-center text-ink-muted">No store audit logs yet.</div>
            ) : (
              data!.auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E9F3EF] text-[#134738]">
                        {log.action.replace(/_/g, ' ')}
                      </span>
                      {log.branch && (
                        <span className="text-[11px] font-semibold text-ink-muted">
                          {log.branch.name}
                        </span>
                      )}
                    </div>
                    <div className="text-ink-primary">{log.summary}</div>
                    <div className="text-[11px] text-ink-muted">
                      By {log.performedByName} ({log.performedByRole.replace(/_/g, ' ')})
                    </div>
                  </div>
                  <div className="text-[11px] text-ink-muted whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </DashboardShell>
  );
}
