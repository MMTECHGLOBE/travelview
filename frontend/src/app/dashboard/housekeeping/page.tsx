'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Clock, Loader2, RefreshCw, Sparkles } from 'lucide-react';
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
      // keep previous view on transient poll error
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
      setFeedback(`Room ${roomNumber} is now cleaned and ready for guests.`);
      await loadQueue();
    } finally {
      setCleaningId(null);
    }
  };

  const pendingCount = data?.pendingCount ?? 0;
  const pendingRoomNumbers = (data?.queue ?? []).map((item) => item.room.roomNumber);
  const pendingRoomsSummary =
    pendingRoomNumbers.length <= 4
      ? pendingRoomNumbers.join(', ')
      : `${pendingRoomNumbers.slice(0, 4).join(', ')} and ${pendingRoomNumbers.length - 4} more`;

  const statusHeading =
    pendingCount === 0
      ? 'All rooms are cleaned and ready'
      : pendingCount === 1
        ? '1 room needs cleaning'
        : `${pendingCount} rooms need cleaning`;

  const statusDetail =
    pendingCount === 0
      ? 'Every room is clean and ready for guests.'
      : pendingCount === 1
        ? `Room ${pendingRoomNumbers[0]} is waiting to be cleaned.`
        : `Rooms ${pendingRoomsSummary} are waiting to be cleaned.`;

  return (
    <DashboardShell
      title="Housekeeping & Laundry"
      subtitle="Room cleaning status and housekeeping tasks"
      allowedRoles={['housekeeping', 'branch_manager', 'super_admin']}
    >
      {/* Room Cleaning Status Banner */}
      <div className="bg-surface-card rounded-2xl border border-surface-border p-5 sm:p-6 flex items-center justify-between gap-4 shadow-luxury">
        <div className="flex items-center gap-4">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 ${
              pendingCount > 0
                ? 'bg-[#FBF6EA] text-[#B8924A] border border-[#E6D1A3]'
                : 'bg-[#E9F3EF] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] border border-[#CBE2D9] dark:border-[#1E4D3E]'
            }`}
          >
            {pendingCount > 0 ? (
              <BellRing className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="font-serif text-lg font-semibold text-ink-primary">
              {statusHeading}
            </div>
            <div className="text-xs text-ink-muted mt-0.5">
              {statusDetail}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={loadQueue}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-surface-border bg-surface-canvas text-xs font-semibold text-[#144537] dark:text-[#8DD3BC] hover:border-[#1B5A48] transition"
          title="Refresh room status"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {feedback && (
        <div className="p-4 rounded-2xl bg-[#E9F3EF] border border-[#CBE2D9] text-[#134738] dark:bg-[#113036] dark:border-[#1E4D3E] dark:text-[#A4D4C3] text-xs font-medium">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <Loader2 className="w-5 h-5 animate-spin text-[#1B5A48]" /> Loading cleaning queue...
        </div>
      ) : (data?.queue ?? []).length === 0 ? (
        <div className="bg-surface-card rounded-2xl border border-surface-border p-12 text-center space-y-3 shadow-luxury">
          <div className="w-12 h-12 rounded-2xl bg-[#E9F3EF] dark:bg-[#113036] text-[#134738] dark:text-[#8DD3BC] flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="font-serif text-xl font-semibold text-ink-primary">
            No rooms waiting for cleaning
          </div>
          <p className="text-xs text-ink-muted max-w-md mx-auto">
            All rooms are currently clean and ready. When a guest checks out at the front desk,
            their room will appear here for cleaning.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {data?.queue.map((item) => (
            <div
              key={item.id}
              className="bg-surface-card rounded-2xl border border-[#E5CFA0] dark:border-[#4B3C1F] p-6 flex flex-col justify-between gap-5 shadow-luxury"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FBF6EA] dark:bg-[#231D14] text-[#9A7228] dark:text-[#E5C98B] border border-[#E5CFA0] dark:border-[#4B3C1F] text-[10px] font-bold uppercase tracking-wider">
                    Needs Cleaning
                  </span>
                  <h2 className="font-serif text-2xl font-semibold text-ink-primary mt-2">
                    Room {item.room.roomNumber}
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {item.room.floor} · {item.room.category.name}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <Clock className="w-3 h-3 text-[#B8924A]" />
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
                className="w-full min-h-[48px] rounded-xl bg-[#0D3127] text-white font-semibold text-xs uppercase tracking-wider hover:bg-[#144537] disabled:opacity-50 transition flex items-center justify-center gap-2 shadow-sm"
              >
                {cleaningId === item.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#E5C98B]" />
                )}
                <span>Mark Room as Cleaned</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Recently Cleaned Log */}
      {(data?.recentCleaned ?? []).length > 0 && (
        <section className="bg-surface-card rounded-2xl border border-surface-border shadow-luxury overflow-hidden">
          <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between">
            <h3 className="font-serif text-base font-semibold text-ink-primary">
              Recently Completed Turnovers
            </h3>
            <span className="text-xs text-ink-muted">
              {data?.recentCleaned.length ?? 0} recent
            </span>
          </div>
          <div className="divide-y divide-surface-border text-xs">
            {data?.recentCleaned.map((c) => (
              <div
                key={c.id}
                className="px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-surface-canvas/60 transition"
              >
                <span className="text-ink-primary">
                  <strong>Room {c.room.roomNumber}</strong>{' '}
                  <span className="text-ink-muted">({c.room.floor})</span> &mdash; Verified by{' '}
                  <span className="font-medium">{c.cleanedStaff?.fullName || 'Housekeeping'}</span>
                </span>
                <span className="text-[11px] text-ink-muted whitespace-nowrap">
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
