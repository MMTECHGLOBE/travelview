'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Loader2,
  Printer,
  Save,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import {
  BookingRecord,
  cancelBooking,
  fetchAvailabilityCalendar,
  lookupBooking,
  modifyBooking,
} from '@/lib/api';
import { formatBookingStatus, formatNaira, formatPaymentMethod, formatPaymentStatus } from '@/lib/utils';
import { PublicNavbar } from '@/components/PublicNavbar';
import { PublicFooter } from '@/components/PublicFooter';
import { LuxuryDateRangePicker } from '@/components/LuxuryDateRangePicker';

function calcNights(start: string, end: string): number {
  const diff =
    new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime();
  return Math.max(1, Math.round(diff / 86_400_000));
}

export default function ManageBookingPage() {
  const [ref, setRef] = useState('');
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [soldOutDates, setSoldOutDates] = useState<Set<string>>(new Set());
  const [editForm, setEditForm] = useState({
    guestName: '',
    guestEmail: '',
    guestPhone: '',
    whatsappNumber: '',
    checkInDate: '',
    checkOutDate: '',
  });

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    setBooking(null);
    setIsEditing(false);

    try {
      const data = await lookupBooking(ref.trim().toUpperCase(), contact.trim());
      setBooking(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'We could not find a booking with those details. Please check your code and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const openEditPanel = async () => {
    if (!booking) return;
    setError(null);
    setNotice(null);
    setEditForm({
      guestName: booking.guestName,
      guestEmail: booking.guestEmail,
      guestPhone: booking.guestPhone,
      whatsappNumber: booking.whatsappNumber || '',
      checkInDate: booking.checkInDate.slice(0, 10),
      checkOutDate: booking.checkOutDate.slice(0, 10),
    });
    setIsEditing(true);

    try {
      const cal = await fetchAvailabilityCalendar(booking.branchId, booking.categoryId, 60);
      setSoldOutDates(new Set(cal.soldOutDates));
    } catch {
      setSoldOutDates(new Set());
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setSavingEdit(true);
    setError(null);
    setNotice(null);

    try {
      const updated = await modifyBooking(booking.bookingRef, {
        contact: contact.trim(),
        guestName: editForm.guestName,
        guestEmail: editForm.guestEmail,
        guestPhone: editForm.guestPhone,
        whatsappNumber: editForm.whatsappNumber || null,
        checkInDate: editForm.checkInDate,
        checkOutDate: editForm.checkOutDate,
      });

      const prevContact = contact.trim().toLowerCase();
      if (prevContact === booking.guestEmail.toLowerCase()) {
        setContact(updated.guestEmail);
      } else if (
        prevContact.replace(/\s+/g, '') === booking.guestPhone.replace(/\s+/g, '').toLowerCase()
      ) {
        setContact(updated.guestPhone);
      }

      setBooking(updated);
      setIsEditing(false);
      setNotice('Your booking has been updated!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your booking. Please try again.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCancel = async () => {
    if (!booking) return;
    setCancelling(true);
    setError(null);
    try {
      const res = await cancelBooking(booking.bookingRef, contact.trim());
      setNotice(res.message);
      setBooking({ ...booking, bookingStatus: 'CANCELLED' });
      setIsEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel your booking. Please try again.');
    } finally {
      setCancelling(false);
    }
  };

  const canModify =
    booking &&
    (booking.bookingStatus === 'CONFIRMED' || booking.bookingStatus === 'PENDING_PAYMENT');

  const previewNights =
    isEditing && editForm.checkInDate && editForm.checkOutDate
      ? calcNights(editForm.checkInDate, editForm.checkOutDate)
      : booking?.nights ?? 1;

  const nightlyRate =
    booking?.category?.basePricePerNight !== undefined
      ? Number(booking.category.basePricePerNight)
      : booking
      ? Number(booking.totalAmount) / Math.max(1, booking.nights)
      : 0;

  const previewTotal = nightlyRate * previewNights;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1A1F24]">
      <PublicNavbar />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-12 space-y-6">
        <div className="text-center space-y-2">
          <div className="text-[10px] uppercase tracking-[0.28em] text-[#166970] font-semibold">
            Self-Service Portal
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#091E32]">
            Manage Bookings
          </h1>
          <p className="text-xs text-ink-muted">
            Enter your booking code and email or phone number to view, change, or cancel your booking.
          </p>
        </div>

        <form
          onSubmit={handleLookup}
          className="rounded-2xl bg-surface-card border border-surface-border p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={ref}
              onChange={(e) => setRef(e.target.value)}
              placeholder="Booking Code (e.g. DMT-2026-849201)"
              className="rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-3 text-sm text-ink-primary uppercase placeholder-ink-muted/70 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
            />
            <input
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Your Email or Phone Number"
              className="rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-3 text-sm text-ink-primary placeholder-ink-muted/70 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] rounded-xl bg-brand-action text-ink-inverse font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-brand-action-hover transition shadow-sm"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Find My Booking</span>
          </button>
        </form>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 animate-fade-in-up">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="p-3.5 rounded-xl bg-brand-action-subtle border border-brand-action/35 text-ink-primary text-xs font-semibold flex items-center gap-2 animate-fade-in-up">
            <CheckCircle2 className="w-4 h-4 text-brand-action flex-shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {booking && (
          <div className="rounded-3xl bg-surface-card border border-surface-border p-6 space-y-5 shadow-md animate-fade-in-up">
            <div className="flex items-start justify-between gap-3 border-b border-surface-border pb-4">
              <div>
                <div className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">
                  Booking Code
                </div>
                <div className="font-mono text-2xl font-black text-ink-primary">
                  {booking.bookingRef}
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-brand-action-subtle text-brand-action border border-brand-action/30">
                {formatBookingStatus(booking.bookingStatus)}
              </span>
            </div>

            {!isEditing ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <span className="text-ink-muted block">Branch</span>
                    <span className="font-semibold text-ink-primary">{booking.branch?.name}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block">Room Type</span>
                    <span className="font-semibold text-ink-primary">
                      {booking.category?.name}
                      {booking.assignedRoom ? ` (Room ${booking.assignedRoom.roomNumber})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted block">Guest Name</span>
                    <span className="font-semibold text-ink-primary">{booking.guestName}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block">Email &amp; Phone</span>
                    <span className="font-semibold text-ink-primary block">
                      {booking.guestEmail}
                    </span>
                    <span className="text-ink-muted">{booking.guestPhone}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block">Stay Dates</span>
                    <span className="font-semibold text-ink-primary">
                      {booking.checkInDate.slice(0, 10)} to {booking.checkOutDate.slice(0, 10)} (
                      {booking.nights} night{booking.nights > 1 ? 's' : ''})
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-muted block">Payment &amp; Total</span>
                    <span className="font-semibold text-ink-primary block">
                      {formatPaymentMethod(booking.paymentMethod)} • {formatPaymentStatus(booking.paymentStatus)}
                    </span>
                    <span className="font-bold text-ink-primary text-sm">
                      {formatNaira(booking.totalAmount)}
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-surface-border flex flex-wrap gap-2">
                  {canModify && (
                    <button
                      type="button"
                      onClick={openEditPanel}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition"
                    >
                      <Edit3 className="w-4 h-4" /> Change Details or Dates
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-surface-border text-xs font-semibold text-ink-primary hover:border-brand-action hover:text-brand-action transition"
                  >
                    <Printer className="w-4 h-4 text-brand-action" /> Print Receipt
                  </button>

                  {canModify && (
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={handleCancel}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-ink-inverse text-xs font-bold disabled:opacity-50 transition"
                    >
                      <XCircle className="w-4 h-4" />
                      {cancelling ? 'Cancelling...' : 'Cancel Booking'}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <form onSubmit={handleSaveEdit} className="space-y-4 animate-fade-in-up">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-lg font-bold text-ink-primary">
                    Change Your Details or Dates
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-surface-canvas"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <LuxuryDateRangePicker
                  compact
                  checkIn={editForm.checkInDate}
                  checkOut={editForm.checkOutDate}
                  disabledDates={soldOutDates}
                  onChange={(nextIn, nextOut) =>
                    setEditForm((prev) => ({
                      ...prev,
                      checkInDate: nextIn,
                      checkOutDate: nextOut,
                    }))
                  }
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase text-ink-muted font-bold">
                      Guest Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editForm.guestName}
                      onChange={(e) => setEditForm({ ...editForm, guestName: e.target.value })}
                      className="w-full rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase text-ink-muted font-bold">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={editForm.guestEmail}
                      onChange={(e) => setEditForm({ ...editForm, guestEmail: e.target.value })}
                      className="w-full rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase text-ink-muted font-bold">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={editForm.guestPhone}
                      onChange={(e) => setEditForm({ ...editForm, guestPhone: e.target.value })}
                      className="w-full rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase text-ink-muted font-bold">
                      WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={editForm.whatsappNumber}
                      onChange={(e) => setEditForm({ ...editForm, whatsappNumber: e.target.value })}
                      placeholder="Optional"
                      className="w-full rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-2.5 text-sm text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-surface-canvas border border-surface-border p-3.5 flex items-center justify-between text-xs">
                  <span className="text-ink-muted">
                    Updated Stay:{' '}
                    <strong className="text-ink-primary">
                      {previewNights} night{previewNights > 1 ? 's' : ''}
                    </strong>
                  </span>
                  <span className="text-sm font-bold text-ink-primary">
                    New Total: {formatNaira(previewTotal)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover disabled:opacity-50 transition"
                  >
                    {savingEdit ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>{savingEdit ? 'Saving...' : 'Save Changes'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-4 py-2.5 rounded-xl border border-surface-border text-xs font-semibold text-ink-muted hover:text-ink-primary"
                  >
                    Go Back
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
