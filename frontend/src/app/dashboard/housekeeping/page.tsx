'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, RefreshCw } from 'lucide-react';
import { DashboardShell } from '@/components/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import {
  fetchHousekeepingQueue,
  HousekeepingQueueResponse,
  markHousekeepingCleaned,
} from '@/lib/api';

export default function HousekeepingDashboardPage() {
  const { staffProfile } = useAuth();
  const [data, setData] = useState<HousekeepingQueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [cleaningId, setCleaningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      const res = await fetchHousekeepingQueue(staffProfile?.branchId ?? undefined);
      setData(res);
    } catch {
      // Keep previous queue on transient poll failure
    } finally {
      setLoading(false);
    }
  }, [staffProfile?.branchId]);

  useEffect(() => {
    if (!staffProfile) return;
    loadQueue();
    const timer = setInterval(loadQueue, 15_000);
    return () => clearInterval(timer);
  }, [staffProfile, loadQueue]);

  const handleMarkCleaned = async (logId: string, roomNumber: string) => {
    setCleaningId(logId);
    setFeedback(null);
    try {
      await markHousekeepingCleaned(logId, staffProfile?.branchId ?? undefined);
      setFeedback(`Room ${roomNumber} marked cleaned and returned to available.`);
      await loadQueue();
    } finally {
      setCleaningId(null);
    }
  };

  return (
    <DashboardShell
      title="Housekeeping"
      subtitle="Rooms waiting for turnover and recent cleaning logs"
      allowedRoles={['housekeeping', 'branch_manager', 'super_admin']}
    >
      {/* Queue Status Header */}
      <div className="bg-surface-card rounded-lg border border-surface-border p-5 flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-ink-primary tabular-nums">
            {data?.pendingCount ?? 0} room{(data?.pendingCount ?? 0) === 1 ? '' : 's'} pending
            cleaning
          </div>
          <div className="text-xs text-ink-muted">
            Refreshes automatically every 15 seconds after front desk check-outs
          </div>
        </div>

        <button
          type="button"
          onClick={loadQueue}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-surface-border bg-surface-card text-xs font-medium text-ink-primary hover:bg-surface-canvas transition-colors duration-150 ease-out"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-medium">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin text-brand-action" /> Loading cleaning queue...
        </div>
      ) : (data?.queue ?? []).length === 0 ? (
        <div className="bg-surface-card rounded-lg border border-surface-border p-10 text-center space-y-1">
          <div className="text-sm font-semibold text-ink-primary">No rooms pending cleaning</div>
          <p className="text-xs text-ink-muted">
            Checked-out rooms will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data?.queue.map((item) => (
            <div
              key={item.id}
              className="bg-surface-card rounded-lg border border-amber-200 dark:border-amber-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-block px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900 text-[11px] font-medium">
                    Needs cleaning
                  </span>
                  <h2 className="text-lg font-semibold tracking-tight text-ink-primary tabular-nums">
                    Room {item.room.roomNumber}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {item.room.floor} &middot; {item.room.category.name}
                  </p>
                </div>
                <span className="text-xs text-ink-muted tabular-nums">
                  {new Date(item.triggeredAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              <button
                type="button"
                disabled={cleaningId === item.id}
                onClick={() => handleMarkCleaned(item.id, item.room.roomNumber)}
                className="w-full h-10 rounded-md bg-brand-action text-ink-inverse font-medium text-xs hover:bg-brand-action-hover disabled:opacity-50 transition-colors duration-150 ease-out flex items-center justify-center gap-1.5"
              >
                {cleaningId === item.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Mark as cleaned</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Recently Cleaned */}
      {(data?.recentCleaned ?? []).length > 0 && (
        <section className="bg-surface-card rounded-lg border border-surface-border overflow-hidden">
          <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between">
            <h3 className="text-sm font-semibold tracking-tight text-ink-primary">
              Recently cleaned
            </h3>
            <span className="text-xs text-ink-muted tabular-nums">
              {data?.recentCleaned.length ?? 0} entries
            </span>
          </div>
          <div className="divide-y divide-surface-border text-xs">
            {data?.recentCleaned.map((c) => (
              <div
                key={c.id}
                className="px-6 py-3 flex items-center justify-between gap-3 hover:bg-surface-canvas/60 transition-colors duration-150 ease-out"
              >
                <span className="text-ink-primary tabular-nums">
                  <span className="font-semibold">Room {c.room.roomNumber}</span>{' '}
                  <span className="text-ink-muted">({c.room.floor})</span> &middot;{' '}
                  {c.cleanedStaff?.fullName || 'Housekeeping'}
                </span>
                <span className="text-ink-muted tabular-nums whitespace-nowrap">
                  {c.cleanedAt ? new Date(c.cleanedAt).toLocaleString() : '—'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </DashboardShell>
  );
}
