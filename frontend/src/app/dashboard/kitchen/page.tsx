'use client';

import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  PackageCheck,
  Plus,
  UtensilsCrossed,
} from 'lucide-react';
import { ROLE_LABELS } from '@travelview/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { formatNaira } from '@/lib/utils';

interface OutletOrder {
  id: string;
  roomOrTable: string;
  department: 'Kitchen' | 'Bar & Lounge' | 'Store / Procurement';
  items: string;
  amount: number;
  status: 'PENDING' | 'PREPARING' | 'DELIVERED';
  createdAt: string;
}

const INITIAL_ORDERS: OutletOrder[] = [
  {
    id: 'ord-1',
    roomOrTable: 'Room 104 (Biz Class)',
    department: 'Kitchen',
    items: '2x Jollof Rice & Grilled Chicken, 2x Bottled Water',
    amount: 14500,
    status: 'PREPARING',
    createdAt: '10 mins ago',
  },
  {
    id: 'ord-2',
    roomOrTable: 'Conference Hall A',
    department: 'Bar & Lounge',
    items: '25x Executive Tea Break & Pastries (Workshop)',
    amount: 62500,
    status: 'PENDING',
    createdAt: 'Just now',
  },
  {
    id: 'ord-3',
    roomOrTable: 'Main Kitchen Store',
    department: 'Store / Procurement',
    items: '2 Bags Rice, Cooking Oil (25L), Fresh Vegetables',
    amount: 185000,
    status: 'DELIVERED',
    createdAt: '1 hr ago',
  },
];

export default function KitchenDashboardPage() {
  const { staffProfile } = useAuth();
  const [orders, setOrders] = useState<OutletOrder[]>(INITIAL_ORDERS);
  const [roomOrTable, setRoomOrTable] = useState('');
  const [department, setDepartment] = useState<OutletOrder['department']>('Kitchen');
  const [items, setItems] = useState('');
  const [amount, setAmount] = useState('');

  const handleAddOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomOrTable.trim() || !items.trim()) return;
    const next: OutletOrder = {
      id: `ord-${Date.now()}`,
      roomOrTable: roomOrTable.trim(),
      department,
      items: items.trim(),
      amount: Number(amount) || 0,
      status: 'PENDING',
      createdAt: 'Just now',
    };
    setOrders((prev) => [next, ...prev]);
    setRoomOrTable('');
    setItems('');
    setAmount('');
  };

  const advanceStatus = (id: string) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const nextStatus =
          o.status === 'PENDING'
            ? 'PREPARING'
            : o.status === 'PREPARING'
            ? 'DELIVERED'
            : 'DELIVERED';
        return { ...o, status: nextStatus };
      })
    );
  };

  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
  const preparingCount = orders.filter((o) => o.status === 'PREPARING').length;
  const deliveredTotal = orders
    .filter((o) => o.status === 'DELIVERED')
    .reduce((sum, o) => sum + o.amount, 0);

  return (
    <DashboardShell
      title="Kitchen, Bar & Store Operations"
      subtitle="Room Service Orders, Banquet Catering & Store Requisitions"
      allowedRoles={['kitchen', 'procurement', 'food_and_beverage', 'branch_manager', 'super_admin']}
    >
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Hotel Branch
            </div>
            <div className="font-serif text-lg font-semibold text-ink-primary mt-1.5">
              {staffProfile?.branch?.name || 'Head Office (All Branches)'}
            </div>
            <div className="text-[11px] text-ink-muted mt-0.5">
              {staffProfile?.department?.name ||
                (staffProfile ? ROLE_LABELS[staffProfile.role] : 'Kitchen')}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center flex-shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              New Orders
            </div>
            <div className="font-serif text-2xl font-semibold text-[#8E6A26] mt-1">
              {pendingCount}
            </div>
            <div className="text-[11px] text-ink-muted mt-0.5">Waiting for kitchen/bar</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FBF6EA] dark:bg-[#231D14] text-[#B8924A] flex items-center justify-center flex-shrink-0">
            <Coffee className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              In Preparation
            </div>
            <div className="font-serif text-2xl font-semibold text-[#144537] dark:text-[#8DD3BC] mt-1">
              {preparingCount}
            </div>
            <div className="text-[11px] text-ink-muted mt-0.5">Currently cooking / packing</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center flex-shrink-0">
            <ChefHat className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-5 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Fulfilled Today
            </div>
            <div className="font-serif text-2xl font-semibold text-ink-primary mt-1 tabular-nums">
              {formatNaira(deliveredTotal)}
            </div>
            <div className="text-[11px] text-ink-muted mt-0.5">Posted to room &amp; hall bills</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center flex-shrink-0">
            <PackageCheck className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Log New Outlet Order / Requisition */}
      <section className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury space-y-4">
        <div className="flex items-center gap-3 border-b border-surface-border pb-4">
          <div className="w-9 h-9 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
            <UtensilsCrossed className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink-primary">
              Log Room Service or Store Ticket
            </h2>
            <p className="text-[11px] text-ink-muted">
              Record restaurant, bar, banquet catering, or store requisitions
            </p>
          </div>
        </div>

        <form onSubmit={handleAddOrder} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            required
            value={roomOrTable}
            onChange={(e) => setRoomOrTable(e.target.value)}
            placeholder="Room # or Hall (e.g. Room 105)"
            className="px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary focus:outline-none focus:border-[#1B5A48]"
          />
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value as OutletOrder['department'])}
            className="px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary focus:outline-none focus:border-[#1B5A48]"
          >
            <option value="Kitchen">Kitchen</option>
            <option value="Bar & Lounge">Bar &amp; Lounge</option>
            <option value="Store / Procurement">Store / Procurement</option>
          </select>
          <input
            type="text"
            required
            value={items}
            onChange={(e) => setItems(e.target.value)}
            placeholder="Items (e.g. 2x Pepper Soup, Tea)"
            className="lg:col-span-2 px-3.5 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary focus:outline-none focus:border-[#1B5A48]"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="₦ Amount"
              className="w-28 px-3 py-2.5 rounded-xl border border-surface-border bg-surface-canvas text-xs text-ink-primary focus:outline-none focus:border-[#1B5A48]"
            />
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D3127] text-white text-xs font-semibold hover:bg-[#144537] transition"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </form>
      </section>

      {/* Active Tickets Queue */}
      <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#144537] dark:text-[#8DD3BC]" />
            <h2 className="font-serif text-base font-semibold text-ink-primary">
              Active Kitchen, Bar &amp; Store Tickets
            </h2>
          </div>
          <span className="text-[11px] font-semibold text-ink-muted">{orders.length} tickets</span>
        </div>

        <div className="divide-y divide-surface-border">
          {orders.map((o) => (
            <div
              key={o.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-canvas/60 transition"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm text-ink-primary">{o.roomOrTable}</span>
                  <span className="px-2 py-0.5 rounded-full bg-surface-canvas border border-surface-border text-[10px] font-semibold text-ink-muted">
                    {o.department}
                  </span>
                  <span className="text-[10px] text-ink-muted">{o.createdAt}</span>
                </div>
                <div className="text-xs text-ink-muted">{o.items}</div>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-semibold text-xs text-ink-primary tabular-nums">
                  {formatNaira(o.amount)}
                </span>
                {o.status === 'DELIVERED' ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#E9F3EF] text-[#134738] border border-[#CBE2D9] text-[11px] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Delivered
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => advanceStatus(o.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-[11px] font-semibold transition ${
                      o.status === 'PENDING'
                        ? 'bg-[#B8924A] text-white hover:bg-[#9E7B3B]'
                        : 'bg-[#0D3127] text-white hover:bg-[#144537]'
                    }`}
                  >
                    {o.status === 'PENDING' ? 'Start Preparing' : 'Mark Delivered'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </DashboardShell>
  );
}
