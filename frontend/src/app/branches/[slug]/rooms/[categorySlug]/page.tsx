'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Loader2,
  Maximize2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { Branch } from '@citystar/shared';
import {
  AvailableCategoryItem,
  BookingRecord,
  createCustomerBooking,
  fetchAvailability,
  fetchAvailabilityCalendar,
  fetchBranchBySlug,
} from '@/lib/api';
import { formatNaira } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { PublicNavbar } from '@/components/PublicNavbar';
import { PublicFooter } from '@/components/PublicFooter';
import { LuxuryDateRangePicker } from '@/components/LuxuryDateRangePicker';

function getDateOffset(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function calcNights(checkIn: string, checkOut: string): number {
  const diff =
    new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime();
  return Math.max(1, Math.round(diff / 86_400_000));
}

function RoomCategoryCheckoutContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { settings } = useSiteSettings();

  const slug = String(params.slug || '');
  const categorySlug = String(params.categorySlug || '');

  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || getDateOffset(0));
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || getDateOffset(1));
  const [branch, setBranch] = useState<Branch | null>(null);
  const [category, setCategory] = useState<AvailableCategoryItem | null>(null);
  const [calendarDays, setCalendarDays] = useState<Array<{ date: string; available: number }>>([]);
  const [soldOutSet, setSoldOutSet] = useState<Set<string>>(new Set());
  const [activeImage, setActiveImage] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'PAYSTACK' | 'PAY_AT_HOTEL'>('PAYSTACK');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);

  useEffect(() => {
    if (user) {
      setGuestEmail((prev) => prev || user.email);
      setGuestName((prev) => prev || user.fullName || '');
    }
  }, [user]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [branchData, availData] = await Promise.all([
        fetchBranchBySlug(slug),
        fetchAvailability({ branchSlug: slug, checkIn, checkOut, guests: 1 }),
      ]);
      setBranch(branchData);
      const matched = availData.categories.find((c) => c.slug === categorySlug) || null;
      setCategory(matched);

      if (matched) {
        const cal = await fetchAvailabilityCalendar(branchData.id, matched.id, 30);
        setCalendarDays(cal.days.map((d) => ({ date: d.date, available: d.available })));
        setSoldOutSet(new Set(cal.soldOutDates));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load room category.');
    } finally {
      setLoading(false);
    }
  }, [slug, categorySlug, checkIn, checkOut]);

  useEffect(() => {
    setActiveImage(0);
    if (slug && categorySlug) loadData();
  }, [slug, categorySlug, loadData]);

  const nights = calcNights(checkIn, checkOut);
  const totalAmount = category ? category.basePricePerNight * nights : 0;

  // Match the homepage Showroom Featured Grid image for this category so the first photo always matches the homepage
  const normalizedCatPath = `/branches/${slug}/rooms/${categorySlug}`.toLowerCase();
  const matchedShowcase =
    settings.editorialShowcase.find(
      (tile) => tile.href.split('?')[0].replace(/\/+$/, '').toLowerCase() === normalizedCatPath
    ) ||
    settings.editorialShowcase.find((tile) =>
      tile.href
        .split('?')[0]
        .replace(/\/+$/, '')
        .toLowerCase()
        .endsWith(`/rooms/${categorySlug.toLowerCase()}`)
    );

  const rawCategoryImages = category?.images && category.images.length > 0 ? category.images : [];
  const mergedImages = matchedShowcase?.image
    ? [matchedShowcase.image, ...rawCategoryImages.filter((img) => img !== matchedShowcase.image)]
    : rawCategoryImages;
  const galleryImages = mergedImages.length > 0 ? mergedImages : ['/hero-main.jpg'];
  const safeActiveImage = activeImage >= galleryImages.length ? 0 : activeImage;

  const goPrevImage = () =>
    setActiveImage((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  const goNextImage = () =>
    setActiveImage((prev) => (prev + 1) % galleryImages.length);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branch || !category) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await createCustomerBooking({
        branchId: branch.id,
        categoryId: category.id,
        guestName,
        guestEmail,
        guestPhone,
        whatsappNumber: whatsappNumber || guestPhone,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        paymentMethod,
      });

      if (paymentMethod === 'PAYSTACK' && res.paystack?.authorizationUrl) {
        window.location.href = res.paystack.authorizationUrl;
        return;
      }

      setConfirmedBooking(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reservation failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface-canvas text-ink-primary">
      <PublicNavbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 sm:py-10 space-y-6">
        <Link
          href={`/branches/${slug}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-action hover:text-brand-action-hover transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {branch?.name || slug}
        </Link>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-brand-action text-sm font-medium">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading suite category...
          </div>
        ) : !category || !branch ? (
          <div className="rounded-2xl bg-surface-card border border-surface-border p-8 text-center text-sm text-ink-muted">
            Room category not found.
          </div>
        ) : confirmedBooking ? (
          <div className="max-w-xl mx-auto rounded-3xl bg-surface-card border border-brand-action/40 p-6 sm:p-8 space-y-5 text-center shadow-lg">
            <CheckCircle2 className="w-12 h-12 text-brand-action mx-auto" />
            <div className="space-y-1">
              <h1 className="font-serif text-2xl font-bold text-ink-primary">
                Reservation Confirmed!
              </h1>
              <p className="text-xs text-ink-muted">
                Present this booking reference at {branch.name} Front Desk for physical room assignment.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-brand-action-subtle border border-dashed border-brand-action">
              <div className="text-[10px] uppercase tracking-[0.2em] text-brand-action font-bold">
                Booking Reference
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-black text-ink-primary tracking-widest mt-1">
                {confirmedBooking.bookingRef}
              </div>
            </div>
            <div className="text-xs text-left space-y-2 border-t border-surface-border pt-4">
              <div className="flex justify-between">
                <span className="text-ink-muted">Category</span>
                <span className="font-semibold text-ink-primary">{category.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Dates</span>
                <span className="font-semibold text-ink-primary">
                  {checkIn} to {checkOut} ({nights} night{nights > 1 ? 's' : ''})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Payment Method</span>
                <span className="font-semibold text-ink-primary">{confirmedBooking.paymentMethod}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-ink-primary pt-2 border-t border-surface-border">
                <span>Total Amount</span>
                <span>{formatNaira(confirmedBooking.totalAmount)}</span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <Link
                href="/manage-booking"
                className="flex-1 py-3 rounded-xl bg-brand-action text-ink-inverse text-xs font-bold hover:bg-brand-action-hover transition"
              >
                Manage Bookings
              </Link>
              <Link
                href={`/branches/${slug}`}
                className="flex-1 py-3 rounded-xl border border-surface-border text-xs font-semibold text-ink-primary hover:border-brand-action transition"
              >
                Back to Branch
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Gallery, Details & 30-Day Availability Calendar */}
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-3xl overflow-hidden border border-surface-border bg-surface-card shadow-sm">
                <div
                  className="relative h-64 sm:h-80 bg-brand-navy overflow-hidden select-none group"
                  onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
                  onTouchEnd={(e) => {
                    if (touchStartX === null || galleryImages.length <= 1) return;
                    const endX = e.changedTouches[0]?.clientX ?? touchStartX;
                    const delta = endX - touchStartX;
                    if (delta > 40) goPrevImage();
                    else if (delta < -40) goNextImage();
                    setTouchStartX(null);
                  }}
                >
                  <img
                    src={galleryImages[safeActiveImage]}
                    alt={`${category.name} — Photo ${safeActiveImage + 1}`}
                    onClick={() => setLightboxOpen(true)}
                    className="w-full h-full object-cover cursor-zoom-in transition duration-300"
                  />

                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label="View fullscreen"
                    className="absolute top-3 right-3 p-2 rounded-full bg-black/55 text-white hover:bg-black/75 transition"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>

                  {galleryImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={goPrevImage}
                        aria-label="Previous photo"
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80 transition"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={goNextImage}
                        aria-label="Next photo"
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/80 transition"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                      <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/60 text-white text-[11px] font-semibold">
                        {safeActiveImage + 1} / {galleryImages.length}
                      </div>
                    </>
                  )}
                </div>

                {galleryImages.length > 1 && (
                  <div className="p-3 flex gap-2 overflow-x-auto bg-surface-canvas border-t border-surface-border">
                    {galleryImages.map((img, idx) => (
                      <button
                        key={`${idx}-${img.slice(0, 24)}`}
                        type="button"
                        onClick={() => setActiveImage(idx)}
                        className={`w-16 h-12 rounded-lg overflow-hidden border-2 flex-shrink-0 transition ${
                          idx === safeActiveImage
                            ? 'border-brand-action ring-1 ring-brand-action'
                            : 'border-transparent opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={img}
                          alt={`${category.name} thumbnail ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {lightboxOpen && (
                  <div
                    className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
                    onClick={() => setLightboxOpen(false)}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(false)}
                      aria-label="Close fullscreen gallery"
                      className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25 transition"
                    >
                      <X className="w-5 h-5" />
                    </button>
                    {galleryImages.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            goPrevImage();
                          }}
                          aria-label="Previous photo"
                          className="absolute left-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/15 text-white hover:bg-white/25 transition"
                        >
                          <ChevronLeft className="w-6 h-6" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            goNextImage();
                          }}
                          aria-label="Next photo"
                          className="absolute right-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/15 text-white hover:bg-white/25 transition"
                        >
                          <ChevronRight className="w-6 h-6" />
                        </button>
                      </>
                    )}
                    <img
                      src={galleryImages[safeActiveImage]}
                      alt={`${category.name} — Fullscreen ${safeActiveImage + 1}`}
                      onClick={(e) => e.stopPropagation()}
                      className="max-h-[85vh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
                    />
                    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-white text-xs font-semibold">
                      {category.name} • {safeActiveImage + 1} / {galleryImages.length}
                    </div>
                  </div>
                )}

                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-brand-gold-subtle text-brand-gold text-[10px] font-bold uppercase tracking-wider">
                        {branch.name}
                      </span>
                      <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ink-primary mt-1">
                        {category.name}
                      </h1>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold text-ink-primary">
                        {formatNaira(category.basePricePerNight)}
                      </div>
                      <div className="text-[11px] text-ink-muted">per night</div>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                    {category.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-ink-primary">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Users className="w-4 h-4 text-brand-action" /> Max {category.maxGuests} Guests
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        category.isAvailable
                          ? 'bg-brand-action-subtle text-brand-action border border-brand-action/30'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {category.isAvailable
                        ? `${category.availableCount} rooms left for selected dates`
                        : 'Sold Out for selected dates'}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-surface-border">
                    <div className="text-[11px] uppercase tracking-wider text-ink-muted font-bold mb-2">
                      Included Amenities
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {category.amenities.map((am) => (
                        <span
                          key={am}
                          className="px-2.5 py-1 rounded-lg bg-surface-canvas border border-surface-border text-xs font-medium text-ink-primary"
                        >
                          {am}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 30-Day Live Availability Grid */}
              <div className="rounded-2xl bg-surface-card border border-surface-border p-5 space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-sm text-ink-primary flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-brand-action" /> Live 30-Day Availability
                  </h2>
                  <span className="text-[11px] text-ink-muted">
                    Tap an available date to set check-in
                  </span>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                  {calendarDays.map((day) => {
                    const isSoldOut = day.available <= 0 || soldOutSet.has(day.date);
                    const isSelected = day.date >= checkIn && day.date < checkOut;
                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={isSoldOut}
                        onClick={() => {
                          setCheckIn(day.date);
                          const next = new Date(`${day.date}T00:00:00Z`);
                          next.setUTCDate(next.getUTCDate() + 1);
                          setCheckOut(next.toISOString().slice(0, 10));
                        }}
                        className={`p-2 rounded-xl border text-center transition ${
                          isSoldOut
                            ? 'bg-red-50 border-red-200 text-red-400 line-through cursor-not-allowed'
                            : isSelected
                            ? 'bg-brand-action text-ink-inverse border-brand-action font-bold shadow-sm'
                            : 'bg-surface-canvas border-surface-border text-ink-primary hover:border-brand-action hover:bg-brand-action-subtle'
                        }`}
                      >
                        <div className="text-[11px] font-semibold">{day.date.slice(5)}</div>
                        <div className="text-[9px] opacity-80">
                          {isSoldOut ? 'Full' : `${day.available} left`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Sticky Checkout Card */}
            <div className="lg:col-span-5">
              <form
                onSubmit={handleCheckout}
                className="sticky top-20 rounded-3xl bg-surface-card border border-surface-border p-5 sm:p-6 space-y-4 shadow-xl"
              >
                <div className="flex items-center justify-between border-b border-surface-border pb-3">
                  <h2 className="font-serif text-xl font-bold text-ink-primary">
                    Reserve {category.name}
                  </h2>
                  <ShieldCheck className="w-5 h-5 text-brand-action" />
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <LuxuryDateRangePicker
                  compact
                  checkIn={checkIn}
                  checkOut={checkOut}
                  disabledDates={soldOutSet}
                  onChange={(nextIn, nextOut) => {
                    setCheckIn(nextIn);
                    setCheckOut(nextOut);
                  }}
                />

                <div className="space-y-3">
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Guest Full Name"
                    className="w-full rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-2.5 text-sm text-ink-primary placeholder-ink-muted/70 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                  />
                  <input
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="Email Address (for booking receipt)"
                    className="w-full rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-2.5 text-sm text-ink-primary placeholder-ink-muted/70 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="tel"
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="Phone Number (+234...)"
                      className="w-full rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-2.5 text-sm text-ink-primary placeholder-ink-muted/70 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                    />
                    <input
                      type="tel"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="WhatsApp (optional)"
                      className="w-full rounded-xl bg-surface-canvas border border-surface-border px-3.5 py-2.5 text-sm text-ink-primary placeholder-ink-muted/70 focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
                    />
                  </div>
                </div>

                {/* Payment Method */}
                <div className="space-y-2">
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted font-bold">
                    Payment Option
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('PAYSTACK')}
                      className={`p-3 rounded-xl border text-left text-xs transition ${
                        paymentMethod === 'PAYSTACK'
                          ? 'bg-brand-action-subtle border-brand-action text-ink-primary font-bold shadow-xs'
                          : 'bg-surface-canvas border-surface-border text-ink-muted hover:border-brand-action'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 text-brand-action mb-1" />
                      <div>Pay Online</div>
                      <div className="text-[10px] text-ink-muted font-normal">
                        Paystack (10-min hold)
                      </div>
                    </button>
                    {branch.policies?.allowPayAtHotel !== false && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('PAY_AT_HOTEL')}
                        className={`p-3 rounded-xl border text-left text-xs transition ${
                          paymentMethod === 'PAY_AT_HOTEL'
                            ? 'bg-brand-action-subtle border-brand-action text-ink-primary font-bold shadow-xs'
                            : 'bg-surface-canvas border-surface-border text-ink-muted hover:border-brand-action'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4 text-brand-action mb-1" />
                        <div>Pay at Hotel</div>
                        <div className="text-[10px] text-ink-muted font-normal">
                          Cash / POS on arrival
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                {/* Price Breakdown */}
                <div className="rounded-xl bg-surface-canvas border border-surface-border p-3.5 text-xs space-y-1.5">
                  <div className="flex justify-between text-ink-muted">
                    <span>
                      {formatNaira(category.basePricePerNight)} &times; {nights} night
                      {nights > 1 ? 's' : ''}
                    </span>
                    <span className="font-semibold text-ink-primary">{formatNaira(totalAmount)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-ink-primary pt-1.5 border-t border-surface-border">
                    <span>Total Due</span>
                    <span>{formatNaira(totalAmount)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !category.isAvailable}
                  className="w-full min-h-[48px] rounded-xl bg-brand-action text-ink-inverse font-bold text-xs uppercase tracking-wider hover:bg-brand-action-hover disabled:opacity-40 transition flex items-center justify-center gap-2 shadow-md"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Locking Inventory...
                    </>
                  ) : !category.isAvailable ? (
                    <span>Sold Out for Selected Dates</span>
                  ) : (
                    <span>
                      {paymentMethod === 'PAYSTACK'
                        ? 'Proceed to Paystack Checkout'
                        : 'Confirm Pay-at-Hotel Reservation'}
                    </span>
                  )}
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}

export default function RoomCategoryCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface-canvas flex items-center justify-center text-brand-action">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <RoomCategoryCheckoutContent />
    </Suspense>
  );
}
