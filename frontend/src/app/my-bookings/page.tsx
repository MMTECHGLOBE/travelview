'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, LogOut } from 'lucide-react';
import { BookingRecord, fetchMyBookings } from '@/lib/api';
import { formatBookingStatus, formatNaira, formatPaymentStatus } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { PublicNavbar } from '@/components/PublicNavbar';
import { PublicFooter } from '@/components/PublicFooter';

export default function MyBookingsPage() {
  const { user, loading: authLoading, signOut } = useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    fetchMyBookings()
      .then(setBookings)
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  }, [authLoading, user]);

  return (
    <div className="min-h-screen flex flex-col bg-surface-canvas text-ink-primary">
      <PublicNavbar />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ink-primary">
              My Bookings
            </h1>
            <p className="text-xs text-ink-muted">All your past and upcoming hotel stays.</p>
          </div>
          {user && (
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-surface-border bg-surface-card text-xs font-semibold text-ink-primary hover:border-red-400 hover:text-red-600 transition"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          )}
        </div>

        {loading || authLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-brand-action text-sm">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading bookings...
          </div>
        ) : !user ? (
          <div className="rounded-2xl bg-surface-card border border-surface-border p-8 text-center space-y-3 shadow-sm">
            <p className="text-sm text-ink-muted">
              Sign in to see your bookings, or use Manage Bookings with your booking code.
            </p>
            <div className="flex justify-center gap-3">
              <Link
                href="/login"
                className="px-5 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition"
              >
                Sign In
              </Link>
              <Link
                href="/manage-booking"
                className="px-5 py-2.5 rounded-xl border border-surface-border text-xs font-semibold text-brand-action hover:border-brand-action hover:bg-brand-action-subtle transition"
              >
                Manage Bookings
              </Link>
            </div>
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl bg-surface-card border border-surface-border p-8 text-center text-sm text-ink-muted shadow-sm">
            You have no bookings yet.{' '}
            <Link href="/" className="text-brand-action font-semibold underline hover:text-brand-action-hover">
              View our hotels
            </Link>
            .
          </div>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl bg-surface-card border border-surface-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-ink-primary">{b.bookingRef}</span>
                    <span className="px-2 py-0.5 rounded-full bg-brand-action-subtle text-brand-action border border-brand-action/30 text-[10px] font-bold">
                      {formatBookingStatus(b.bookingStatus)}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-ink-primary">
                    {b.branch?.name} — {b.category?.name}
                  </div>
                  <div className="text-xs text-ink-muted">
                    {b.checkInDate.slice(0, 10)} to {b.checkOutDate.slice(0, 10)} ({b.nights} nights)
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-base font-bold text-ink-primary">
                    {formatNaira(b.totalAmount)}
                  </div>
                  <div className="text-[11px] text-brand-action font-semibold">
                    {formatPaymentStatus(b.paymentStatus)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
