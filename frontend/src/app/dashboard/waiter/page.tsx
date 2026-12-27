'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { Branch } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { fetchPublicBranches } from '@/lib/api';
import {
  cancelKitchenOrder,
  createKitchenOrder,
  fetchKitchenOverview,
  KitchenOverviewResponse,
  updateKitchenOrderStatus,
} from '@/lib/ops-api';
import { formatNaira } from '@/lib/utils';

const INPUT_CLASS =
  'px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-[#1B5A48] transition';

const STATUS_META: Record<string, { label: string; badge: string }> = {
  PENDING: {
    label: 'Waiting for Kitchen',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  ACCEPTED: {
    label: 'Accepted by Kitchen',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  PREPARING: {
    label: 'Cooking Now',
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  READY: {
    label: 'Ready for Pickup',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  SERVED: {
    label: 'Served',
    badge: 'bg-[#E9F3EF] text-[#134738] border-[#CBE2D9]',
  },
  REJECTED: {
    label: 'Rejected by Kitchen',
    badge: 'bg-red-50 text-red-700 border-red-200',
  },
  CANCELLED: {
    label: 'Cancelled',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

interface CartItem {
  key: string;
  menuItemId: string | null;
  itemName: string;
  quantity: number;
  unitPrice: number;
}

export default function WaiterDashboardPage() {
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
  const canServe = [
    'super_admin',
    'branch_manager',
    'kitchen_manager',
    'waiter',
    'food_and_beverage',
  ].includes(staffProfile?.role || '');

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>('ALL');
  const [data, setData] = useState<KitchenOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Menu browse filters
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategory, setMenuCategory] = useState('ALL');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [customItemQty, setCustomItemQty] = useState('1');

  // Active Order Ticket
  const [roomOrTable, setRoomOrTable] = useState('');
  const [guestName, setGuestName] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);

  // Order Tracker Filter
  const [orderTab, setOrderTab] = useState<'ACTIVE' | 'READY' | 'SERVED' | 'ALL'>('ACTIVE');

  useEffect(() => {
    if (!staffProfile) return;
    if (isCorporate) {
      fetchPublicBranches()
        .then((list) => {
          setBranches(list);
          if (list.length > 0) {
            setBranchId((prev) => (prev === 'ALL' ? list[0].id : prev));
          }
        })
        .catch(() => {});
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

  const loadData = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await fetchKitchenOverview(effectiveBranchId);
        setData(res);
      } catch (err) {
        if (!silent) {
          setFeedback({
            type: 'err',
            text: err instanceof Error ? err.message : 'Could not load menu and kitchen orders.',
          });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [effectiveBranchId]
  );

  useEffect(() => {
    if (staffProfile) loadData();
  }, [staffProfile, loadData]);

  // Auto-refresh every 15 seconds so waiters see READY orders from the kitchen automatically
  useEffect(() => {
    if (!staffProfile) return;
    const timer = setInterval(() => {
      loadData(true);
    }, 15_000);
    return () => clearInterval(timer);
  }, [staffProfile, loadData]);

  const branchMenuItems = useMemo(() => {
    const items = data?.menuItems ?? [];
    if (!writeBranchId) return items;
    return items.filter((m) => m.branchId === writeBranchId);
  }, [data?.menuItems, writeBranchId]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of branchMenuItems) {
      if (item.category) set.add(item.category);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [branchMenuItems]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return branchMenuItems.filter((item) => {
      if (menuCategory !== 'ALL' && item.category !== menuCategory) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [branchMenuItems, menuCategory, menuSearch]);

  const addMenuItemToCart = (item: { id: string; name: string; price: number }) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === item.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItemId === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          key: item.id,
          menuItemId: item.id,
          itemName: item.name,
          quantity: 1,
          unitPrice: item.price,
        },
      ];
    });
  };

  const addCustomItemToCart = () => {
    const name = customItemName.trim();
    const qty = Math.max(1, parseInt(customItemQty, 10) || 1);
    const price = Math.max(0, Number(customItemPrice) || 0);
    if (!name) {
      setFeedback({ type: 'err', text: 'Please enter the custom food or drink name.' });
      return;
    }
    setCart((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        menuItemId: null,
        itemName: name,
        quantity: qty,
        unitPrice: price,
      },
    ]);
    setCustomItemName('');
    setCustomItemPrice('');
    setCustomItemQty('1');
    setShowCustomForm(false);
    setFeedback(null);
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const removeCartItem = (key: string) => {
    setCart((prev) => prev.filter((c) => c.key !== key));
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

  const handleSendToKitchen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomOrTable.trim()) {
      setFeedback({ type: 'err', text: 'Please enter the Table or Room number.' });
      return;
    }
    if (cart.length === 0) {
      setFeedback({ type: 'err', text: 'Please add at least one food or drink item first.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await createKitchenOrder({
        branchId: writeBranchId || undefined,
        roomOrTable: roomOrTable.trim(),
        guestName: guestName.trim() || undefined,
        notes: orderNotes.trim() || undefined,
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          itemName: c.itemName,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
        })),
      });
      setCart([]);
      setRoomOrTable('');
      setGuestName('');
      setOrderNotes('');
      setFeedback({
        type: 'ok',
        text: 'Order sent to the Kitchen! You will see updates here as the kitchen accepts and prepares it.',
      });
      await loadData(true);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send order to the kitchen.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkServed = async (orderId: string) => {
    setBusyId(orderId);
    setFeedback(null);
    try {
      await updateKitchenOrderStatus(orderId, 'SERVED');
      setFeedback({ type: 'ok', text: 'Order marked as Served.' });
      await loadData(true);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not mark order as served.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelPending = async (orderId: string) => {
    setBusyId(orderId);
    setFeedback(null);
    try {
      await cancelKitchenOrder(orderId, {
        reason: 'Cancelled by waiter before kitchen accepted',
        reverseStock: false,
      });
      setFeedback({ type: 'ok', text: 'Pending order cancelled.' });
      await loadData(true);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not cancel order.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const allOrders = data?.orders ?? [];
  const readyCount = allOrders.filter((o) => o.status === 'READY').length;
  const activeCount = allOrders.filter((o) =>
    ['PENDING', 'ACCEPTED', 'PREPARING'].includes(o.status)
  ).length;
  const servedCount = allOrders.filter((o) => o.status === 'SERVED').length;

  const visibleOrders = allOrders.filter((o) => {
    if (orderTab === 'READY') return o.status === 'READY';
    if (orderTab === 'SERVED') return o.status === 'SERVED';
    if (orderTab === 'ACTIVE') {
      return ['PENDING', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status);
    }
    return true;
  });

  return (
    <DashboardShell
      title="Waiter & Food Orders"
      subtitle="Take guest food orders, send them straight to the kitchen, and serve when ready"
      allowedRoles={[
        'super_admin',
        'corporate_viewer',
        'branch_manager',
        'waiter',
        'food_and_beverage',
        'kitchen_manager',
        'front_desk',
      ]}
    >
      {/* Corporate Branch Selector */}
      {isCorporate && branches.length > 0 && (
        <div className="bg-surface-card rounded-2xl border border-surface-border px-5 py-3.5 shadow-luxury flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Select Branch for Orders
          </span>
          <select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setCart([]);
            }}
            className="px-3.5 py-2 rounded-xl border border-surface-border text-xs font-semibold bg-surface-canvas text-ink-primary"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.state})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className={`rounded-2xl border p-5 shadow-luxury ${
            readyCount > 0
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-surface-card border-surface-border'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
              Ready to Serve
            </span>
            <BellRing
              className={`w-4 h-4 ${readyCount > 0 ? 'text-emerald-700 animate-pulse' : 'text-ink-muted'}`}
            />
          </div>
          <div className="font-serif text-2xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {readyCount}
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
              In Kitchen
            </span>
            <Clock className="w-4 h-4 text-[#B8924A]" />
          </div>
          <div className="font-serif text-2xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {activeCount}
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
              Served Orders
            </span>
            <CheckCircle2 className="w-4 h-4 text-[#134738]" />
          </div>
          <div className="font-serif text-2xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {servedCount}
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
              Menu Dishes
            </span>
            <UtensilsCrossed className="w-4 h-4 text-[#134738]" />
          </div>
          <div className="font-serif text-2xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {branchMenuItems.length}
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

      {/* Main Split: Menu Picker + Order Ticket */}
      {canCreateOrder && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Tap-to-Add Menu */}
          <section className="xl:col-span-7 bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
                  <UtensilsCrossed className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-semibold text-ink-primary">
                    Menu Items
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    Tap any meal or drink to add it to the guest&apos;s order
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-surface-border text-xs font-semibold text-ink-primary hover:border-[#1B5A48]"
              >
                <Plus className="w-3.5 h-3.5 text-[#134738]" />
                {showCustomForm ? 'Hide Custom Item' : 'Add Custom Item'}
              </button>
            </div>

            {showCustomForm && (
              <div className="p-4 rounded-xl bg-surface-canvas border border-surface-border space-y-3">
                <div className="text-xs font-semibold text-ink-primary">
                  Add Off-Menu / Custom Item
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    placeholder="Food or drink name"
                    className={`sm:col-span-2 ${INPUT_CLASS}`}
                  />
                  <input
                    type="number"
                    min={0}
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value)}
                    placeholder="Price (₦)"
                    className={INPUT_CLASS}
                  />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      value={customItemQty}
                      onChange={(e) => setCustomItemQty(e.target.value)}
                      placeholder="Qty"
                      className={`w-16 ${INPUT_CLASS}`}
                    />
                    <button
                      type="button"
                      onClick={addCustomItemToCart}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537]"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Search + Category Filter */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Search menu items..."
                  className={`w-full pl-9 ${INPUT_CLASS}`}
                />
              </div>

              {categories.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMenuCategory(cat)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                        menuCategory === cat
                          ? 'bg-[#0D3127] text-white border-[#0D3127]'
                          : 'bg-surface-canvas text-ink-muted border-surface-border hover:border-[#1B5A48]'
                      }`}
                    >
                      {cat === 'ALL' ? 'All Menu' : cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading menu...
              </div>
            ) : filteredMenu.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs text-ink-muted">
                  No menu items found for this branch yet.
                </p>
                <p className="text-[11px] text-ink-muted">
                  Ask the Kitchen Manager to add dishes under Kitchen &amp; Ops → Menu &amp; Recipes, or click <strong>Add Custom Item</strong> above.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
                {filteredMenu.map((item) => {
                  const inCart = cart.find((c) => c.menuItemId === item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => addMenuItemToCart(item)}
                      className={`text-left p-4 rounded-xl border transition flex items-start justify-between gap-3 ${
                        inCart
                          ? 'bg-[#E9F3EF]/70 border-[#1B5A48]'
                          : 'bg-surface-canvas border-surface-border hover:border-[#1B5A48]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink-primary truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-ink-muted mt-0.5">{item.category}</div>
                        <div className="text-xs font-semibold text-[#134738] mt-1.5 tabular-nums">
                          {formatNaira(item.price)}
                        </div>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0D3127] text-white text-[11px] font-semibold">
                        <Plus className="w-3 h-3 text-[#E5C98B]" />
                        {inCart ? `${inCart.quantity}` : 'Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right: Current Order Slip */}
          <form
            onSubmit={handleSendToKitchen}
            className="xl:col-span-5 bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-4"
          >
            <div className="flex items-center gap-3 border-b border-surface-border pb-3">
              <div className="w-9 h-9 rounded-xl bg-[#B8924A] text-white flex items-center justify-center">
                <ChefHat className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink-primary">
                  Order to Send to Kitchen
                </h2>
                <p className="text-[11px] text-ink-muted">
                  Enter table or room details and send straight to kitchen
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Table or Room Number *
                </label>
                <input
                  type="text"
                  required
                  value={roomOrTable}
                  onChange={(e) => setRoomOrTable(e.target.value)}
                  placeholder="e.g. Table 4 or Room 204"
                  className={`w-full ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Guest Name (Optional)
                </label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="e.g. Mr. Musa"
                  className={`w-full ${INPUT_CLASS}`}
                />
              </div>
            </div>

            {/* Quick Location Presets */}
            <div className="flex flex-wrap gap-1.5">
              {['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Lounge', 'Poolside'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRoomOrTable(preset)}
                  className="px-2.5 py-1 rounded-lg bg-surface-canvas border border-surface-border text-[10px] font-semibold text-ink-muted hover:text-ink-primary hover:border-[#1B5A48]"
                >
                  {preset}
                </button>
              ))}
            </div>

            {/* Cart Items */}
            <div className="rounded-xl border border-surface-border bg-surface-canvas p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
                <span>Selected Items ({cart.reduce((s, c) => s + c.quantity, 0)})</span>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-red-600 hover:underline text-[11px]"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="py-6 text-center text-xs text-ink-muted">
                  No items added yet. Tap items from the menu on the left.
                </div>
              ) : (
                <div className="divide-y divide-surface-border max-h-56 overflow-y-auto">
                  {cart.map((item) => (
                    <div
                      key={item.key}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-ink-primary truncate">
                          {item.itemName}
                        </div>
                        <div className="text-[11px] text-ink-muted tabular-nums">
                          {formatNaira(item.unitPrice)} each
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, -1)}
                          className="w-7 h-7 rounded-lg border border-surface-border bg-surface-card flex items-center justify-center hover:border-[#1B5A48]"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center font-bold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, 1)}
                          className="w-7 h-7 rounded-lg border border-surface-border bg-surface-card flex items-center justify-center hover:border-[#1B5A48]"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <span className="w-20 text-right font-semibold text-ink-primary tabular-nums">
                          {formatNaira(item.quantity * item.unitPrice)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeCartItem(item.key)}
                          className="p-1 text-ink-muted hover:text-red-600"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2.5 border-t border-surface-border flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted">Order Total</span>
                <span className="font-serif text-lg font-semibold text-ink-primary tabular-nums">
                  {formatNaira(cartTotal)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                Notes for Kitchen (Optional)
              </label>
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="e.g. Less pepper, serve hot, no onions"
                className={`w-full ${INPUT_CLASS}`}
              />
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50 transition"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4 text-[#E5C98B]" />
              )}
              Send Order to Kitchen
            </button>
          </form>
        </div>
      )}

      {/* Live Kitchen Order Status Tracker */}
      <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              Live Kitchen Orders
            </h2>
            <p className="text-[11px] text-ink-muted">
              Updates automatically every 15 seconds when the kitchen accepts, cooks, or finishes an order
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ACTIVE', label: `Active (${activeCount + readyCount})` },
                { key: 'READY', label: `Ready to Serve (${readyCount})` },
                { key: 'SERVED', label: `Served (${servedCount})` },
                { key: 'ALL', label: 'All Orders' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setOrderTab(t.key)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                  orderTab === t.key
                    ? 'bg-[#0D3127] text-white border-[#0D3127]'
                    : 'bg-surface-canvas text-ink-muted border-surface-border'
                }`}
              >
                {t.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-surface-border text-[11px] font-semibold text-ink-primary hover:border-[#1B5A48]"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading orders...
          </div>
        ) : visibleOrders.length === 0 ? (
          <div className="p-10 text-center text-xs text-ink-muted">
            No orders in this list right now.
          </div>
        ) : (
          <div className="divide-y divide-surface-border">
            {visibleOrders.map((order) => {
              const meta = STATUS_META[order.status] || {
                label: order.status,
                badge: 'bg-slate-100 text-slate-700 border-slate-200',
              };
              const isBusy = busyId === order.id;

              return (
                <div
                  key={order.id}
                  className={`p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    order.status === 'READY' ? 'bg-emerald-50/50' : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-ink-primary">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs font-semibold text-ink-primary">
                        {order.roomOrTable}
                      </span>
                      {order.guestName && (
                        <span className="text-xs text-ink-muted">· {order.guestName}</span>
                      )}
                      <span className="text-[11px] text-ink-muted">
                        · {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="text-xs text-ink-primary">
                      {order.items.map((it) => `${it.quantity}x ${it.itemName}`).join(' · ')}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
                      <span className="font-semibold text-ink-primary tabular-nums">
                        Total: {formatNaira(order.totalAmount)}
                      </span>
                      <span>Sent by {order.createdBy.fullName}</span>
                      {order.notes && <span>Note: {order.notes}</span>}
                      {order.rejectionReason && (
                        <span className="text-red-700 font-semibold">
                          Kitchen Note: {order.rejectionReason}
                        </span>
                      )}
                      {order.cancellationReason && (
                        <span className="text-slate-600">
                          Cancelled: {order.cancellationReason}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {order.status === 'READY' && canServe && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleMarkServed(order.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#E5C98B]" />
                        )}
                        Mark as Served
                      </button>
                    )}

                    {order.status === 'PENDING' && canCreateOrder && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancelPending(order.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-100 disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancel Order
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
