'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  Users,
} from 'lucide-react';
import { Branch } from '@citystar/shared';
import { AvailableCategoryItem, fetchAvailability, fetchBranchBySlug } from '@/lib/api';
import { formatNaira } from '@/lib/utils';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { PublicNavbar } from '@/components/PublicNavbar';
import { PublicFooter } from '@/components/PublicFooter';
import { LuxuryDateRangePicker } from '@/components/LuxuryDateRangePicker';

function getDateOffset(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function BranchDetailContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const { settings } = useSiteSettings();
  const slug = String(params.slug || '');

  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || getDateOffset(0));
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || getDateOffset(1));
  const [guests, setGuests] = useState(Number(searchParams.get('guests') || '2'));

  const [branch, setBranch] = useState<Branch | null>(null);
  const [categories, setCategories] = useState<AvailableCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBranchAndAvailability = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [branchData, availData] = await Promise.all([
        fetchBranchBySlug(slug),
        fetchAvailability({ branchSlug: slug, checkIn, checkOut, guests }),
      ]);
      setBranch(branchData);
      setCategories(availData.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load branch details.');
    } finally {
      setLoading(false);
    }
  }, [slug, checkIn, checkOut, guests]);

  useEffect(() => {
    if (slug) loadBranchAndAvailability();
  }, [slug, loadBranchAndAvailability]);

  return (
    <div className="min-h-screen flex flex-col bg-surface-canvas text-ink-primary">
      <PublicNavbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 space-y-8">
        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Branch Banner + Filter Bar */}
        <section className="relative rounded-3xl border border-surface-border bg-surface-card shadow-md">
          <div
            className="h-56 sm:h-64 bg-cover bg-center rounded-t-3xl overflow-hidden"
            style={{ backgroundImage: `url('${branch?.heroImage || '/hero-main.jpg'}')` }}
          >
            <div className="w-full h-full bg-gradient-to-t from-brand-navy via-brand-navy/60 to-transparent flex flex-col justify-end p-5 sm:p-8 text-ink-inverse">
              <span className="inline-block w-fit px-3 py-1 rounded-full bg-brand-gold-subtle text-brand-gold text-[10px] font-bold uppercase tracking-[0.2em]">
                {branch?.state || 'Nigeria'}
              </span>
              <h1 className="font-serif text-2xl sm:text-4xl font-bold mt-2">
                {branch?.name || `${slug.charAt(0).toUpperCase() + slug.slice(1)} Branch`}
              </h1>
              {branch && (
                <div className="flex flex-wrap gap-4 mt-2 text-xs text-ink-inverse/90">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-brand-action" /> {branch.address}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-brand-action" /> {branch.phone}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-6 border-t border-surface-border grid grid-cols-1 sm:grid-cols-4 gap-3 bg-surface-card rounded-b-3xl">
            <div className="sm:col-span-2">
              <LuxuryDateRangePicker
                checkIn={checkIn}
                checkOut={checkOut}
                onChange={(nextIn, nextOut) => {
                  setCheckIn(nextIn);
                  setCheckOut(nextOut);
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-ink-muted font-bold flex items-center gap-1">
                <Users className="w-3 h-3 text-brand-action" /> Guests
              </label>
              <select
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
                className="w-full min-h-[46px] rounded-xl bg-surface-canvas border border-surface-border px-3 text-sm font-semibold text-ink-primary focus:outline-none focus:border-brand-action focus:ring-2 focus:ring-brand-action/25"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} Guest{n > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={loadBranchAndAvailability}
                className="w-full min-h-[46px] rounded-xl bg-brand-action text-ink-inverse font-bold text-xs uppercase tracking-wider hover:bg-brand-action-hover transition shadow-sm"
              >
                Refresh Availability
              </button>
            </div>
          </div>
        </section>

        {/* Room Categories Grid */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-surface-border pb-3">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-ink-primary">
              Room Categories
            </h2>
            <span className="text-xs text-ink-muted">
              Physical room numbers are assigned by Front Desk at check-in
            </span>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-brand-action text-sm font-medium">
              <Loader2 className="w-5 h-5 animate-spin" /> Checking real-time inventory...
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-2xl bg-surface-card border border-surface-border p-8 text-center text-sm text-ink-muted">
              No room categories match {guests} guest(s) at this branch.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {categories.map((cat) => {
                const normalizedCatPath = `/branches/${slug}/rooms/${cat.slug}`.toLowerCase();
                const matchedShowcase =
                  settings.editorialShowcase.find(
                    (tile) =>
                      tile.href.split('?')[0].replace(/\/+$/, '').toLowerCase() === normalizedCatPath
                  ) ||
                  settings.editorialShowcase.find((tile) =>
                    tile.href
                      .split('?')[0]
                      .replace(/\/+$/, '')
                      .toLowerCase()
                      .endsWith(`/rooms/${cat.slug.toLowerCase()}`)
                  );
                const coverImage = matchedShowcase?.image || cat.images?.[0] || '/hero-main.jpg';

                return (
                <div
                  key={cat.id}
                  className="rounded-2xl overflow-hidden bg-surface-card border border-surface-border flex flex-col justify-between shadow-sm hover:border-brand-action hover:shadow-lg transition-all duration-300"
                >
                  <div>
                    <div
                      className="h-44 bg-cover bg-center relative"
                      style={{
                        backgroundImage: `url('${coverImage}')`,
                      }}
                    >
                      <span
                        className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-bold shadow-sm ${
                          cat.isAvailable
                            ? 'bg-brand-action text-ink-inverse'
                            : 'bg-red-600 text-ink-inverse'
                        }`}
                      >
                        {cat.isAvailable
                          ? `${cat.availableCount} room${cat.availableCount > 1 ? 's' : ''} left`
                          : 'Sold Out for selected dates'}
                      </span>
                    </div>

                    <div className="p-5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-lg font-bold text-ink-primary">{cat.name}</h3>
                        <div className="text-right flex-shrink-0">
                          <div className="text-base font-bold text-ink-primary">
                            {formatNaira(cat.basePricePerNight)}
                          </div>
                          <div className="text-[10px] text-ink-muted">per night</div>
                        </div>
                      </div>

                      <p className="text-xs text-ink-muted leading-relaxed line-clamp-2">
                        {cat.description}
                      </p>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {cat.amenities.slice(0, 4).map((am) => (
                          <span
                            key={am}
                            className="px-2 py-0.5 rounded-md bg-surface-canvas border border-surface-border text-[10px] font-medium text-ink-primary"
                          >
                            {am}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3 border-t border-surface-border/60">
                    <span className="text-[11px] text-ink-muted inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-brand-action" /> Up to {cat.maxGuests} guests
                    </span>

                    <Link
                      href={`/branches/${slug}/rooms/${cat.slug}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                        cat.isAvailable
                          ? 'bg-brand-action text-ink-inverse hover:bg-brand-action-hover shadow-sm'
                          : 'bg-surface-canvas text-ink-muted border border-surface-border hover:border-brand-action hover:text-brand-action'
                      }`}
                    >
                      <span>{cat.isAvailable ? 'Book Now' : 'Other Dates'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Branch Photo Gallery */}
        {branch?.galleryImages && branch.galleryImages.length > 1 && (
          <section className="space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-ink-primary">
              Property Gallery
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {branch.galleryImages.map((imgUrl, idx) => (
                <div
                  key={`${imgUrl.slice(0, 32)}-${idx}`}
                  className="h-36 sm:h-44 rounded-2xl bg-cover bg-center border border-surface-border shadow-sm"
                  style={{ backgroundImage: `url('${imgUrl}')` }}
                />
              ))}
            </div>
          </section>
        )}

        {/* Policies Card */}
        {branch?.policies && (
          <section className="rounded-2xl bg-surface-card border border-surface-border border-l-4 border-l-brand-action p-5 sm:p-6 space-y-3 shadow-sm">
            <h3 className="font-serif text-lg font-bold text-ink-primary flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-brand-action" /> Branch Policies
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-ink-muted">
              <div>
                <div className="text-ink-primary font-bold uppercase text-[10px]">
                  Check-In / Out
                </div>
                <p className="mt-1">
                  Check-in from {branch.policies.checkInTime || '14:00'} • Check-out by{' '}
                  {branch.policies.checkOutTime || '12:00'}
                </p>
              </div>
              <div>
                <div className="text-ink-primary font-bold uppercase text-[10px]">Cancellation</div>
                <p className="mt-1">
                  {branch.policies.cancellationPolicy ||
                    'Free cancellation up to 24 hours before arrival.'}
                </p>
              </div>
              <div>
                <div className="text-ink-primary font-bold uppercase text-[10px]">
                  Payment Options
                </div>
                <p className="mt-1">
                  Paystack Online (Card / Transfer / USSD)
                  {branch.policies.allowPayAtHotel !== false ? ' & Pay at Hotel' : ''}.
                </p>
              </div>
            </div>
          </section>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}

export default function BranchDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface-canvas flex items-center justify-center text-brand-action">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <BranchDetailContent />
    </Suspense>
  );
}
