'use client';

import React from 'react';
import { ROLE_LABELS } from '@citystar/shared';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';

export default function KitchenDashboardPage() {
  const { staffProfile } = useAuth();

  return (
    <DashboardShell
      title="Kitchen & Ops"
      subtitle="Kitchen, food and beverage, and procurement desk"
      allowedRoles={['kitchen', 'procurement', 'food_and_beverage', 'branch_manager', 'super_admin']}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-1">
          <div className="text-xs text-ink-muted">Branch</div>
          <div className="text-base font-semibold tracking-tight text-ink-primary">
            {staffProfile?.branch?.name || 'All branches'}
          </div>
        </div>

        <div className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-1">
          <div className="text-xs text-ink-muted">Department</div>
          <div className="text-base font-semibold tracking-tight text-ink-primary">
            {staffProfile?.department?.name ||
              (staffProfile ? ROLE_LABELS[staffProfile.role] : 'Kitchen')}
          </div>
        </div>

        <div className="bg-surface-card rounded-lg border border-surface-border p-5 space-y-1">
          <div className="text-xs text-ink-muted">Signed in as</div>
          <div className="text-base font-semibold tracking-tight text-ink-primary">
            {staffProfile?.fullName}
          </div>
        </div>
      </div>

      <section className="bg-surface-card rounded-lg border border-surface-border p-6 space-y-2">
        <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
          Department workspace
        </h2>
        <p className="text-xs text-ink-muted leading-relaxed max-w-2xl">
          This workspace is scoped to your assigned branch for kitchen orders, room service
          preparation, and store requisitions.
        </p>
      </section>
    </DashboardShell>
  );
}
