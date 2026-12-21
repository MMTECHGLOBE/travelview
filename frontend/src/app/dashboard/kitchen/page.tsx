'use client';

import React from 'react';
import { Building2, ChefHat, Clock, ShieldCheck, UtensilsCrossed } from 'lucide-react';
import { ROLE_LABELS } from '@citystar/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';

export default function KitchenDashboardPage() {
  const { staffProfile } = useAuth();

  return (
    <DashboardShell
      title="Kitchen & Departmental Operations"
      subtitle="Culinary Desk • Food & Beverages • Store & Procurement Operations"
      allowedRoles={['kitchen', 'procurement', 'food_and_beverage', 'branch_manager', 'super_admin']}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Active Property
            </div>
            <div className="font-serif text-xl font-semibold text-ink-primary mt-1.5">
              {staffProfile?.branch?.name || 'Corporate HQ (All Branches)'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center flex-shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Assigned Department
            </div>
            <div className="font-serif text-xl font-semibold text-[#144537] dark:text-[#8DD3BC] mt-1.5">
              {staffProfile?.department?.name ||
                (staffProfile ? ROLE_LABELS[staffProfile.role] : 'Kitchen')}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#FBF6EA] dark:bg-[#231D14] text-[#B8924A] flex items-center justify-center flex-shrink-0">
            <UtensilsCrossed className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-surface-card rounded-2xl border border-surface-border p-6 shadow-luxury flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] font-semibold text-ink-muted">
              Shift Officer on Duty
            </div>
            <div className="font-serif text-xl font-semibold text-ink-primary mt-1.5">
              {staffProfile?.fullName}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#EEF5F2] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center flex-shrink-0">
            <Clock className="w-4 h-4" />
          </div>
        </div>
      </div>

      <section className="bg-surface-card rounded-2xl border border-surface-border p-6 sm:p-7 space-y-4 shadow-luxury">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0D3127] text-[#E5C98B] flex items-center justify-center">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink-primary">
              Culinary &amp; Store Operations Workspace
            </h2>
            <p className="text-[11px] text-ink-muted">
              Branch-isolated departmental console for Kitchen, Room Service &amp; Procurement
            </p>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-ink-muted leading-relaxed max-w-3xl">
          Your departmental workspace is active and scoped to your assigned hotel property. Room
          service tickets, banquet catering prep schedules, and store inventory requisitions are
          coordinated directly through this console.
        </p>

        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#134738] dark:text-[#8DD3BC] bg-[#E9F3EF] dark:bg-[#113036] border border-[#CBE2D9] dark:border-[#1E4D3E] px-3.5 py-2 rounded-xl">
          <ShieldCheck className="w-4 h-4" /> Property Clearance Active
        </div>
      </section>
    </DashboardShell>
  );
}
