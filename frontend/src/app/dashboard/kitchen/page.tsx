'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  History,
  Loader2,
  PackageCheck,
  Plus,
  Trash2,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { Branch } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchPublicBranches } from '@/lib/api';
import {
  acceptKitchenOrder,
  cancelKitchenOrder,
  createKitchenMenuItem,
  createKitchenOrder,
  fetchKitchenOverview,
  KitchenOverviewResponse,
  recordFoodWastage,
  rejectKitchenOrder,
  updateKitchenOrderStatus,
  updateMenuItemRecipe,
} from '@/lib/ops-api';
import { formatNaira } from '@/lib/utils';

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] transition';

const ORDER_STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-sky-50 text-sky-800 border-sky-200',
  PREPARING: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  READY: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  SERVED: 'bg-[#E9F3EF] text-[#134738] border-[#CBE2D9]',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function KitchenDashboardPage() {
  const { staffProfile } = useAuth();
  const isCorporate =
    staffProfile?.role === 'super_admin' || staffProfile?.role === 'corporate_viewer';
  const canCreateOrder = [
    'super_admin',
    'branch_manager',
    'kitchen_manager',
    'waiter',
    'food_and_beverage',
    'front_desk',
  ].includes(staffProfile?.role || '');
  const canProcessKitchen = [
    'super_admin',
    'branch_manager',
    'kitchen_manager',
    'kitchen',
  ].includes(staffProfile?.role || '');
  const canServe = [
    'super_admin',
    'branch_manager',
    'kitchen_manager',
    'waiter',
    'food_and_beverage',
  ].includes(staffProfile?.role || '');
  const canEditRecipes = ['super_admin', 'branch_manager', 'kitchen_manager'].includes(
    staffProfile?.role || ''
  );

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>('ALL');
  const [tab, setTab] = useState<'orders' | 'recipes' | 'wastage' | 'consumption'>('orders');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [data, setData] = useState<KitchenOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Waiter New Order Form
  const [roomOrTable, setRoomOrTable] = useState('');
  const [guestName, setGuestName] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [selectedMenuId, setSelectedMenuId] = useState('');
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [orderQty, setOrderQty] = useState('1');
  const [cart, setCart] = useState<
    Array<{ menuItemId?: string | null; itemName: string; quantity: number; unitPrice: number }>
  >([]);

  // Menu Item Form
  const [newDishName, setNewDishName] = useState('');
  const [newDishCategory, setNewDishCategory] = useState('Main Course');
  const [newDishPrice, setNewDishPrice] = useState('');

  // Recipe Editor Modal State
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [recipeRows, setRecipeRows] = useState<
    Array<{ inventoryItemId: string; quantity: string; unit: string }>
  >([]);

  // Reject / Cancel Modal State
  const [actionModal, setActionModal] = useState<{
    orderId: string;
    orderNumber: string;
    mode: 'reject' | 'cancel';
    canReverseStock: boolean;
  } | null>(null);
  const [modalReason, setModalReason] = useState('');
  const [modalReverseStock, setModalReverseStock] = useState(false);

  // Wastage Form
  const [wasteItemName, setWasteItemName] = useState('');
  const [wasteInvId, setWasteInvId] = useState('');
  const [wasteQty, setWasteQty] = useState('');
  const [wasteUnit, setWasteUnit] = useState('g');
  const [wasteCost, setWasteCost] = useState('');
  const [wasteReason, setWasteReason] = useState('');
  const [wasteDeduct, setWasteDeduct] = useState(false);

  useEffect(() => {
    if (!staffProfile) return;
    if (isCorporate) {
      fetchPublicBranches().then(setBranches).catch(() => {});
    } else if (staffProfile.branchId) {
      setBranchId(staffProfile.branchId);
    }
  }, [staffProfile, isCorporate]);

  const effectiveBranchId = isCorporate ? (branchId === 'ALL' ? undefined : branchId) : staffProfile?.branchId ?? undefined;
  const writeBranchId = effectiveBranchId || branches[0]?.id || '';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchKitchenOverview(effectiveBranchId);
      setData(res);
      if (!selectedMenuId && res.menuItems[0]) {
        setSelectedMenuId(res.menuItems[0].id);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not load kitchen data.' });
    } finally {
      setLoading(false);
    }
  }, [effectiveBranchId, selectedMenuId]);

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  const branchMenuItems = (data?.menuItems ?? []).filter(
    (m) => !writeBranchId || m.branchId === writeBranchId
  );
  const branchStoreItems = (data?.storeItems ?? []).filter(
    (s) => !writeBranchId || s.branchId === writeBranchId
  );

  const addLineToOrder = () => {
    const qty = Math.max(1, Number(orderQty) || 1);
    if (selectedMenuId) {
      const found = branchMenuItems.find((m) => m.id === selectedMenuId);
      if (!found) return;
      setCart((prev) => [
        ...prev,
        { menuItemId: found.id, itemName: found.name, quantity: qty, unitPrice: found.price },
      ]);
      setOrderQty('1');
    } else if (customItemName.trim()) {
      setCart((prev) => [
        ...prev,
        {
          menuItemId: null,
          itemName: customItemName.trim(),
          quantity: qty,
          unitPrice: Number(customItemPrice) || 0,
        },
      ]);
      setCustomItemName('');
      setCustomItemPrice('');
      setOrderQty('1');
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomOrTable.trim()) return;
    const itemsToSubmit =
      cart.length > 0
        ? cart
        : selectedMenuId
        ? (() => {
            const found = branchMenuItems.find((m) => m.id === selectedMenuId);
            return found
              ? [{ menuItemId: found.id, itemName: found.name, quantity: Math.max(1, Number(orderQty) || 1), unitPrice: found.price }]
              : [];
          })()
        : customItemName.trim()
        ? [{ menuItemId: null, itemName: customItemName.trim(), quantity: Math.max(1, Number(orderQty) || 1), unitPrice: Number(customItemPrice) || 0 }]
        : [];

    if (itemsToSubmit.length === 0) {
      setFeedback({ type: 'err', text: 'Please select a dish or type an item before placing the order.' });
      return;
    }

    setFeedback(null);
    try {
      await createKitchenOrder({
        branchId: writeBranchId,
        roomOrTable: roomOrTable.trim(),
        guestName: guestName.trim() || undefined,
        notes: orderNotes.trim() || undefined,
        items: itemsToSubmit,
      });
      setRoomOrTable('');
      setGuestName('');
      setOrderNotes('');
      setCart([]);
      setCustomItemName('');
      setCustomItemPrice('');
      setOrderQty('1');
      setFeedback({ type: 'ok', text: 'Food order sent to the kitchen!' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not place order.' });
    }
  };

  const handleAcceptOrder = async (orderId: string) => {
    setBusyId(orderId);
    setFeedback(null);
    try {
      const res = await acceptKitchenOrder(orderId);
      const msg =
        res.deductions.length > 0
          ? `Order accepted! Auto-deducted from store: ${res.deductions
              .map((d) => `${d.deducted} ${d.unit} ${d.name}`)
              .join(', ')}.`
          : 'Order accepted and ready for preparation.';
      setFeedback({ type: 'ok', text: msg });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not accept order.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusStep = async (orderId: string, nextStatus: 'PREPARING' | 'READY' | 'SERVED') => {
    setBusyId(orderId);
    setFeedback(null);
    try {
      await updateKitchenOrderStatus(orderId, nextStatus);
      setFeedback({ type: 'ok', text: `Order updated to ${nextStatus}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmActionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal || !modalReason.trim()) return;
    setBusyId(actionModal.orderId);
    setFeedback(null);
    try {
      if (actionModal.mode === 'reject') {
        await rejectKitchenOrder(actionModal.orderId, modalReason.trim());
        setFeedback({ type: 'ok', text: `Order ${actionModal.orderNumber} rejected.` });
      } else {
        await cancelKitchenOrder(actionModal.orderId, {
          reason: modalReason.trim(),
          reverseStock: actionModal.canReverseStock && modalReverseStock,
        });
        setFeedback({
          type: 'ok',
          text: `Order ${actionModal.orderNumber} cancelled${
            actionModal.canReverseStock && modalReverseStock ? ' and deducted ingredients returned to store' : ''
          }.`,
        });
      }
      setActionModal(null);
      setModalReason('');
      setModalReverseStock(false);
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createKitchenMenuItem({
        branchId: writeBranchId,
        name: newDishName.trim(),
        category: newDishCategory,
        price: Number(newDishPrice) || 0,
      });
      setNewDishName('');
      setNewDishPrice('');
      setFeedback({ type: 'ok', text: 'Menu item added! You can now configure its recipe ingredients.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not add menu item.' });
    }
  };

  const openRecipeEditor = (menuItem: KitchenOverviewResponse['menuItems'][number]) => {
    setEditingMenuId(menuItem.id);
    setRecipeRows(
      menuItem.recipeIngredients.length > 0
        ? menuItem.recipeIngredients.map((ri) => ({
            inventoryItemId: ri.inventoryItemId,
            quantity: String(ri.quantity),
            unit: ri.unit,
          }))
        : branchStoreItems[0]
        ? [{ inventoryItemId: branchStoreItems[0].id, quantity: '1', unit: branchStoreItems[0].unit }]
        : []
    );
  };

  const handleSaveRecipe = async () => {
    if (!editingMenuId) return;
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
      setFeedback({ type: 'ok', text: 'Recipe ingredients saved! Store stock will deduct automatically on order acceptance.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not save recipe.' });
    }
  };

  const handleRecordWastage = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await recordFoodWastage({
        branchId: writeBranchId,
        inventoryItemId: wasteInvId || null,
        itemName: wasteItemName.trim(),
        quantity: Number(wasteQty),
        unit: wasteUnit.trim(),
        estimatedCost: Number(wasteCost) || 0,
        reason: wasteReason.trim(),
        deductFromStore: wasteDeduct && Boolean(wasteInvId),
      });
      setWasteItemName('');
      setWasteQty('');
      setWasteCost('');
      setWasteReason('');
      setWasteDeduct(false);
      setFeedback({ type: 'ok', text: 'Food wastage recorded separately from normal kitchen consumption.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Could not record wastage.' });
    }
  };

  const visibleOrders = (data?.orders ?? []).filter(
    (o) => statusFilter === 'ALL' || o.status === statusFilter
  );

  return (
    <DashboardShell
      title="Kitchen, Orders & Recipes"
      subtitle="Waiter Food Orders, Recipe Ingredient Deductions & Food Wastage"
      allowedRoles={[
        'super_admin',
        'corporate_viewer',
        'branch_manager',
        'kitchen',
        'kitchen_manager',
        'waiter',
        'food_and_beverage',
        'front_desk',
      ]}
    >
      {/* Super Admin Branch Filter */}
      {isCorporate && branches.length > 0 && (
        <div className="bg-surface-card rounded-2xl border border-surface-border px-5 py-3.5 shadow-luxury flex flex-wrap items-center justify-between gap-3">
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

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Pending Orders
            </div>
            <div className="font-serif text-2xl font-semibold text-[#8E6A26] mt-1 tabular-nums">
              {data?.summary.pendingCount ?? 0}
            </div>
            <div className="text-[11px] text-ink-muted mt-0.5">Waiting for kitchen approval</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FBF6EA] dark:bg-[#231D14] text-[#B8924A] flex items-center justify-center">
            <Coffee className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Active in Kitchen
            </div>
            <div className="font-serif text-2xl font-semibold text-[#144537] dark:text-[#8DD3BC] mt-1 tabular-nums">
              {data?.summary.activeCount ?? 0}
            </div>
            <div className="text-[11px] text-ink-muted mt-0.5">Accepted, Preparing &amp; Ready</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center">
            <ChefHat className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Served Sales
            </div>
            <div className="font-serif text-2xl font-semibold text-ink-primary mt-1 tabular-nums">
              {formatNaira(data?.summary.servedRevenue ?? 0)}
            </div>
            <div className="text-[11px] text-ink-muted mt-0.5">
              {data?.summary.servedCount ?? 0} orders served
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center">
            <PackageCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Food Wastage Cost
            </div>
            <div className="font-serif text-2xl font-semibold text-red-700 mt-1 tabular-nums">
              {formatNaira(data?.summary.wastageCost ?? 0)}
            </div>
            <div className="text-[11px] text-ink-muted mt-0.5">
              {data?.wastageLogs.length ?? 0} logged entries
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#E9F3EF] border-[#CBE2D9] text-[#134738] dark:bg-[#113036] dark:border-[#1E4D3E] dark:text-[#A4D4C3]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Module Tabs */}
      <div className="bg-surface-card rounded-2xl border border-surface-border p-2 shadow-luxury inline-flex flex-wrap gap-1.5">
        {[
          { id: 'orders' as const, label: `Food Orders (${data?.orders.length ?? 0})`, icon: UtensilsCrossed },
          { id: 'recipes' as const, label: `Menu & Recipes (${data?.menuItems.length ?? 0})`, icon: BookOpen },
          { id: 'wastage' as const, label: `Food Wastage (${data?.wastageLogs.length ?? 0})`, icon: AlertTriangle },
          { id: 'consumption' as const, label: `Ingredient Deductions (${data?.consumptionHistory.length ?? 0})`, icon: History },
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
          <Loader2 className="w-5 h-5 animate-spin text-[#1B5A48]" /> Loading kitchen operations...
        </div>
      ) : tab === 'orders' ? (
        <div className="space-y-6">
          {/* Waiter / Staff Place New Order */}
          {canCreateOrder && (
            <section className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-4">
              <div className="flex items-center gap-3 border-b border-surface-border pb-4">
                <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
                  <UtensilsCrossed className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-ink-primary">
                    Place a Food Order
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    Select menu dishes with recipes so ingredients deduct automatically when Kitchen accepts
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmitOrder} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={roomOrTable}
                    onChange={(e) => setRoomOrTable(e.target.value)}
                    placeholder="Room # or Table (e.g. Room 204 or Table 5)"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Guest Name (optional)"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="text"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Special notes (e.g. less pepper)"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                  <select
                    value={selectedMenuId}
                    onChange={(e) => setSelectedMenuId(e.target.value)}
                    className={`sm:col-span-5 ${INPUT_CLASS}`}
                  >
                    <option value="">-- Custom / Unlisted Dish --</option>
                    {branchMenuItems.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} — {formatNaira(m.price)} ({m.recipeIngredients.length} recipe ingredients)
                      </option>
                    ))}
                  </select>

                  {!selectedMenuId && (
                    <>
                      <input
                        type="text"
                        value={customItemName}
                        onChange={(e) => setCustomItemName(e.target.value)}
                        placeholder="Custom item name"
                        className={`sm:col-span-3 ${INPUT_CLASS}`}
                      />
                      <input
                        type="number"
                        min={0}
                        value={customItemPrice}
                        onChange={(e) => setCustomItemPrice(e.target.value)}
                        placeholder="Unit ₦"
                        className={`sm:col-span-2 ${INPUT_CLASS}`}
                      />
                    </>
                  )}

                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={orderQty}
                    onChange={(e) => setOrderQty(e.target.value)}
                    placeholder="Plates"
                    className={`sm:col-span-1 ${INPUT_CLASS}`}
                  />

                  <button
                    type="button"
                    onClick={addLineToOrder}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl border border-[#1B5A48] text-[#134738] dark:text-[#8DD3BC] text-xs font-semibold hover:bg-[#E9F3EF] transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Dish
                  </button>
                </div>

                {cart.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-surface-canvas border border-surface-border space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Order Items ({cart.length})
                    </div>
                    {cart.map((c, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink-primary">
                          {c.quantity}× {c.itemName}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="tabular-nums text-ink-muted">
                            {formatNaira(c.quantity * c.unitPrice)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-red-600 hover:underline text-[11px]"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition shadow-sm"
                >
                  <Plus className="w-4 h-4 text-[#E5C98B]" /> Send Order to Kitchen
                </button>
              </form>
            </section>
          )}

          {/* Status Filter + Order Queue */}
          <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
            <div className="px-6 py-4 border-b border-surface-border flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
                <h2 className="font-serif text-base font-semibold text-ink-primary">
                  Live Kitchen Orders
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['ALL', 'PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'REJECTED', 'CANCELLED'].map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                        statusFilter === st
                          ? 'bg-[#0D3127] text-white border-[#0D3127]'
                          : 'bg-surface-canvas text-ink-muted border-surface-border'
                      }`}
                    >
                      {st === 'ALL' ? 'All' : st}
                    </button>
                  )
                )}
              </div>
            </div>

            {visibleOrders.length === 0 ? (
              <div className="p-10 text-center text-xs text-ink-muted">
                No kitchen orders found for this filter.
              </div>
            ) : (
              <div className="divide-y divide-surface-border">
                {visibleOrders.map((o) => {
                  const prepStarted =
                    Boolean(o.preparationStartedAt) ||
                    o.status === 'PREPARING' ||
                    o.status === 'READY';
                  return (
                    <div key={o.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-ink-primary">
                            {o.orderNumber}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              ORDER_STATUS_BADGE[o.status] || ''
                            }`}
                          >
                            {o.status}
                          </span>
                          <span className="text-xs font-semibold text-ink-primary">
                            {o.roomOrTable}
                          </span>
                          <span className="text-[11px] text-ink-muted">
                            · {o.branch.name} · By {o.createdBy.fullName}
                          </span>
                        </div>
                        <div className="text-xs text-ink-primary">
                          {o.items.map((it) => `${it.quantity}× ${it.itemName}`).join(', ')}
                        </div>
                        <div className="text-[11px] text-ink-muted flex flex-wrap gap-3">
                          <span>Total: {formatNaira(o.totalAmount)}</span>
                          {o.stockDeducted && (
                            <span className="text-[#134738] dark:text-[#8DD3BC] font-semibold">
                              ✓ Ingredients deducted from store
                            </span>
                          )}
                          {o.stockReversed && (
                            <span className="text-amber-700 font-semibold">
                              ↩ Ingredients reversed
                            </span>
                          )}
                          {o.rejectionReason && (
                            <span className="text-red-600">Rejected: {o.rejectionReason}</span>
                          )}
                          {o.cancellationReason && (
                            <span className="text-slate-600">Cancelled: {o.cancellationReason}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {o.status === 'PENDING' && canProcessKitchen && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === o.id}
                              onClick={() => handleAcceptOrder(o.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition"
                            >
                              {busyId === o.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#E5C98B]" />
                              )}
                              Accept &amp; Deduct Stock
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  orderId: o.id,
                                  orderNumber: o.orderNumber,
                                  mode: 'reject',
                                  canReverseStock: false,
                                })
                              }
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-100 transition"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}

                        {o.status === 'ACCEPTED' && canProcessKitchen && (
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => handleStatusStep(o.id, 'PREPARING')}
                            className="px-3.5 py-2 rounded-xl bg-[#B8924A] text-white text-xs font-semibold hover:bg-[#9E7B3B] transition"
                          >
                            Start Preparing
                          </button>
                        )}

                        {o.status === 'PREPARING' && canProcessKitchen && (
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => handleStatusStep(o.id, 'READY')}
                            className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition"
                          >
                            Mark Ready
                          </button>
                        )}

                        {o.status === 'READY' && canServe && (
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => handleStatusStep(o.id, 'SERVED')}
                            className="px-3.5 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition"
                          >
                            Mark Served
                          </button>
                        )}

                        {['PENDING', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status) && (
                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({
                                orderId: o.id,
                                orderNumber: o.orderNumber,
                                mode: 'cancel',
                                canReverseStock: o.stockDeducted && !prepStarted && canEditRecipes,
                              })
                            }
                            className="px-3 py-2 rounded-xl border border-surface-border text-xs font-semibold text-ink-muted hover:text-red-700 hover:border-red-300 transition"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : tab === 'recipes' ? (
        <div className="space-y-6">
          {canEditRecipes && (
            <form
              onSubmit={handleCreateMenuItem}
              className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-4"
            >
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Add Menu Dish
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={newDishName}
                  onChange={(e) => setNewDishName(e.target.value)}
                  placeholder="Dish Name (e.g. Rice and Chicken)"
                  className={INPUT_CLASS}
                />
                <select
                  value={newDishCategory}
                  onChange={(e) => setNewDishCategory(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="Main Course">Main Course</option>
                  <option value="Breakfast">Breakfast</option>
                  <option value="Drinks & Bar">Drinks &amp; Bar</option>
                  <option value="Banquet & Catering">Banquet &amp; Catering</option>
                </select>
                <input
                  type="number"
                  required
                  min={0}
                  value={newDishPrice}
                  onChange={(e) => setNewDishPrice(e.target.value)}
                  placeholder="Price per Plate (₦)"
                  className={INPUT_CLASS}
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition"
                >
                  + Add Dish
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(data?.menuItems ?? []).map((m) => (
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
                  {canEditRecipes && (
                    <button
                      type="button"
                      onClick={() => openRecipeEditor(m)}
                      className="px-3 py-1.5 rounded-lg border border-[#1B5A48] text-[#134738] dark:text-[#8DD3BC] text-xs font-semibold hover:bg-[#E9F3EF] transition"
                    >
                      Edit Recipe
                    </button>
                  )}
                </div>

                {m.recipeIngredients.length === 0 ? (
                  <p className="text-xs text-ink-muted italic">
                    No recipe ingredients set yet.
                  </p>
                ) : (
                  <div className="space-y-1.5 border-t border-surface-border pt-3">
                    {m.recipeIngredients.map((ri) => (
                      <div key={ri.id} className="flex items-center justify-between text-xs">
                        <span className="text-ink-primary font-medium">
                          {ri.inventoryItem.name}
                        </span>
                        <span className="text-ink-muted tabular-nums">
                          {ri.quantity} {ri.unit} per plate (Store: {ri.inventoryItem.currentStock}{' '}
                          {ri.inventoryItem.unit})
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {editingMenuId === m.id && (
                  <div className="pt-3 border-t border-surface-border space-y-3">
                    <div className="text-xs font-bold text-ink-primary">
                      Configure Recipe Ingredients (per 1 plate)
                    </div>
                    {recipeRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <select
                          value={row.inventoryItemId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const found = branchStoreItems.find((s) => s.id === nextId);
                            setRecipeRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, inventoryItemId: nextId, unit: found?.unit || r.unit }
                                  : r
                              )
                            );
                          }}
                          className={`col-span-6 ${INPUT_CLASS}`}
                        >
                          {branchStoreItems.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.unit})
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
                              prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                            )
                          }
                          placeholder="Qty"
                          className={`col-span-3 ${INPUT_CLASS}`}
                        />
                        <input
                          type="text"
                          value={row.unit}
                          onChange={(e) =>
                            setRecipeRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r))
                            )
                          }
                          placeholder="g/ml/pcs"
                          className={`col-span-2 ${INPUT_CLASS}`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRecipeRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 p-2 text-red-600 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setRecipeRows((prev) => [
                            ...prev,
                            {
                              inventoryItemId: branchStoreItems[0]?.id || '',
                              quantity: '100',
                              unit: branchStoreItems[0]?.unit || 'g',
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
                          onClick={handleSaveRecipe}
                          className="px-4 py-1.5 rounded-lg bg-[#0D3127] text-white text-xs font-semibold"
                        >
                          Save Recipe
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'wastage' ? (
        <div className="space-y-6">
          {canProcessKitchen && (
            <form
              onSubmit={handleRecordWastage}
              className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-4"
            >
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Record Food Wastage
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={wasteInvId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setWasteInvId(id);
                    const found = branchStoreItems.find((s) => s.id === id);
                    if (found) {
                      setWasteItemName(found.name);
                      setWasteUnit(found.unit);
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">-- Prepared Food / Custom Item --</option>
                  {branchStoreItems.map((s) => (
                    <option key={s.id} value={s.id}>
                      Store Ingredient: {s.name} ({s.currentStock} {s.unit})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={wasteItemName}
                  onChange={(e) => setWasteItemName(e.target.value)}
                  placeholder="Wasted Food or Ingredient Name"
                  className={INPUT_CLASS}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    required
                    min={0.01}
                    value={wasteQty}
                    onChange={(e) => setWasteQty(e.target.value)}
                    placeholder="Quantity"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="text"
                    required
                    value={wasteUnit}
                    onChange={(e) => setWasteUnit(e.target.value)}
                    placeholder="Unit (g/plates)"
                    className={INPUT_CLASS}
                  />
                </div>
                <input
                  type="number"
                  min={0}
                  value={wasteCost}
                  onChange={(e) => setWasteCost(e.target.value)}
                  placeholder="Estimated Cost (₦)"
                  className={INPUT_CLASS}
                />
                <input
                  type="text"
                  required
                  value={wasteReason}
                  onChange={(e) => setWasteReason(e.target.value)}
                  placeholder="Reason (e.g. spoiled, burnt, cancelled after cooking)"
                  className={`sm:col-span-2 ${INPUT_CLASS}`}
                />
              </div>
              {wasteInvId && (
                <label className="inline-flex items-center gap-2 text-xs text-ink-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wasteDeduct}
                    onChange={(e) => setWasteDeduct(e.target.checked)}
                  />
                  <span>Also deduct this ingredient from branch store balance</span>
                </label>
              )}
              <div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition"
                >
                  Record Food Wastage
                </button>
              </div>
            </form>
          )}

          <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
            <div className="px-6 py-4 border-b border-surface-border font-serif text-base font-semibold text-ink-primary">
              Food Wastage History
            </div>
            <div className="divide-y divide-surface-border text-xs">
              {(data?.wastageLogs ?? []).length === 0 ? (
                <div className="p-8 text-center text-ink-muted">No food wastage recorded.</div>
              ) : (
                data!.wastageLogs.map((w) => (
                  <div key={w.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-ink-primary">
                        {w.itemName} — {w.quantity} {w.unit}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {w.reason} · {w.branch.name} · Recorded by {w.recordedBy.fullName}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-red-700 tabular-nums">
                        {formatNaira(w.estimatedCost)}
                      </div>
                      <div className="text-[10px] text-ink-muted">
                        {new Date(w.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : (
        <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
          <div className="px-6 py-4 border-b border-surface-border font-serif text-base font-semibold text-ink-primary">
            Ingredient Consumption Linked to Kitchen Orders
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-canvas text-ink-muted uppercase text-[10px]">
                <tr>
                  <th className="px-5 py-3">Order</th>
                  <th className="px-5 py-3">Ingredient</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Qty Change</th>
                  <th className="px-5 py-3">Balance</th>
                  <th className="px-5 py-3">Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {(data?.consumptionHistory ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-ink-muted">
                      No ingredient deductions yet. Accept an order with a configured recipe to see deductions here.
                    </td>
                  </tr>
                ) : (
                  data!.consumptionHistory.map((c) => (
                    <tr key={c.id}>
                      <td className="px-5 py-3 font-mono font-semibold text-ink-primary">
                        {c.kitchenOrder?.orderNumber || '—'}
                      </td>
                      <td className="px-5 py-3 font-medium text-ink-primary">{c.item.name}</td>
                      <td className="px-5 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            c.transactionType === 'KITCHEN_REVERSAL'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-[#E9F3EF] text-[#134738]'
                          }`}
                        >
                          {c.transactionType === 'KITCHEN_REVERSAL' ? 'Reversed' : 'Deducted'}
                        </span>
                      </td>
                      <td className="px-5 py-3 tabular-nums font-semibold">
                        {c.quantityChange > 0 ? `+${c.quantityChange}` : c.quantityChange} {c.unit}
                      </td>
                      <td className="px-5 py-3 tabular-nums text-ink-muted">
                        {c.previousBalance} → {c.newBalance} {c.unit}
                      </td>
                      <td className="px-5 py-3 text-ink-muted">{c.performedBy.fullName}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Reject / Cancel Modal */}
      {actionModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setActionModal(null)}
        >
          <form
            onSubmit={handleConfirmActionModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface-card border border-surface-border p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-serif text-lg font-semibold text-ink-primary">
              {actionModal.mode === 'reject'
                ? `Reject Order ${actionModal.orderNumber}`
                : `Cancel Order ${actionModal.orderNumber}`}
            </h3>
            <textarea
              required
              rows={3}
              value={modalReason}
              onChange={(e) => setModalReason(e.target.value)}
              placeholder="Enter reason..."
              className={`w-full ${INPUT_CLASS}`}
            />
            {actionModal.mode === 'cancel' && actionModal.canReverseStock && (
              <label className="flex items-center gap-2 text-xs text-ink-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalReverseStock}
                  onChange={(e) => setModalReverseStock(e.target.checked)}
                />
                <span>Return deducted ingredients back to store (only allowed before cooking starts)</span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-xl border border-surface-border text-xs font-semibold text-ink-muted"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
              >
                Confirm {actionModal.mode === 'reject' ? 'Rejection' : 'Cancellation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
