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
import { Branch, isLegacyHeroImage, resolveCategoryGalleryImages } from '@travelview/shared';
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
      setError(err instanceof Error ? err.message : 'Could not load hotel details. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [slug, checkIn, checkOut, guests]);

  useEffect(() => {
    if (slug) loadBranchAndAvailability();
  }, [slug, loadBranchAndAvailability]);

  const branchHeroUrl =
    branch?.heroImage && !isLegacyHeroImage(branch.heroImage)
      ? branch.heroImage.trim()
      : '';

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#1A1F24]">
      <PublicNavbar />

      {/* Full-Width Branch Editorial Hero */}
      <section className="relative bg-[#091E32] text-white">
        <div
          className="h-64 sm:h-80 bg-cover bg-center relative transition-all duration-300"
          style={branchHeroUrl ? { backgroundImage: `url('${branchHeroUrl}')` } : undefined}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/30" />
          <div className="relative max-w-6xl mx-auto h-full px-4 sm:px-6 flex flex-col justify-end pb-8">
            <div className="text-[10px] uppercase tracking-[0.28em] text-white/80 font-semibold">
              {branch?.state || 'Nigeria'}
            </div>
            <h1 className="font-serif text-3xl sm:text-5xl font-normal tracking-wide mt-1">
              {branch?.name || `${slug.charAt(0).toUpperCase() + slug.slice(1)} Branch`}
            </h1>
            {branch && (
              <div className="flex flex-wrap gap-5 mt-3 text-xs text-white/85">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> {branch.address}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" /> {branch.phone}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Clean Availability Filter Bar */}
        <section className="bg-[#FAF8F5] border border-stone-200 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-4 gap-3.5">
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
            <label className="text-[10px] uppercase tracking-[0.18em] text-stone-500 font-semibold flex items-center gap-1">
              <Users className="w-3 h-3 text-[#091E32]" /> Guests
            </label>
            <select
              value={guests}
              onChange={(e) => setGuests(Number(e.target.value))}
              className="w-full min-h-[46px] bg-white border border-stone-200 px-3 text-sm font-semibold text-[#091E32] focus:outline-none focus:border-[#091E32]"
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
              className="w-full min-h-[46px] bg-[#091E32] text-white font-semibold text-[11px] uppercase tracking-[0.2em] hover:bg-[#166970] transition"
            >
              Check Rooms
            </button>
          </div>
        </section>

        {/* Room Categories Grid */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-stone-200 pb-4">
            <h2 className="font-serif text-2xl sm:text-3xl font-normal tracking-wide uppercase text-[#091E32]">
              Available Room Categories
            </h2>
            <span className="text-xs text-stone-500">
              Your physical room number is assigned at reception upon arrival
            </span>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-[#166970] text-sm font-medium">
              <Loader2 className="w-5 h-5 animate-spin" /> Checking available rooms...
            </div>
          ) : categories.length === 0 ? (
            <div className="bg-[#FAF8F5] border border-stone-200 p-8 text-center text-sm text-stone-600">
              No rooms fit {guests} guest(s) at this hotel.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {categories.map((cat) => {
                const coverImage = resolveCategoryGalleryImages({
                  branchSlug: slug,
                  categorySlug: cat.slug,
                  categoryImages: cat.images,
                  editorialShowcase: settings.editorialShowcase,
                  branchHeroImage: branch?.heroImage,
                })[0];

                return (
                <div
                  key={cat.id}
                  className="group bg-white border border-stone-200 flex flex-col justify-between hover:border-[#091E32] transition"
                >
                  <div>
                    <Link
                      href={`/branches/${slug}/rooms/${cat.slug}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
                      className="block h-56 overflow-hidden relative bg-[#091E32]"
                    >
                      {coverImage ? (
                        <img
                          src={coverImage}
                          alt={cat.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-700"
                        />
                      ) : null}
                      <span
                        className={`absolute top-3 right-3 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${
                          cat.isAvailable
                            ? 'bg-white/95 text-[#091E32]'
                            : 'bg-red-700 text-white'
                        }`}
                      >
                        {cat.isAvailable
                          ? `${cat.availableCount} left`
                          : 'Sold Out'}
                      </span>
                    </Link>

                    <div className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-xl text-[#091E32]">{cat.name}</h3>
                        <div className="text-right flex-shrink-0">
                          <div className="text-base font-semibold text-[#091E32]">
                            {formatNaira(cat.basePricePerNight)}
                          </div>
                          <div className="text-[10px] uppercase tracking-wider text-stone-500">per night</div>
                        </div>
                      </div>

                      <p className="text-xs text-stone-600 leading-relaxed line-clamp-2">
                        {cat.description}
                      </p>

                      <div className="text-[11px] text-stone-500 pt-1">
                        {cat.amenities.slice(0, 4).join(' • ')}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-4 flex items-center justify-between gap-3 border-t border-stone-100">
                    <span className="text-[11px] text-stone-500 inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#166970]" /> Up to {cat.maxGuests} guests
                    </span>

                    <Link
                      href={`/branches/${slug}/rooms/${cat.slug}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.15em] transition ${
                        cat.isAvailable
                          ? 'bg-[#091E32] text-white hover:bg-[#166970]'
                          : 'border border-stone-300 text-stone-600 hover:border-[#091E32] hover:text-[#091E32]'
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
              Hotel Photos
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
              <CheckCircle2 className="w-5 h-5 text-brand-action" /> Hotel Rules &amp; Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-ink-muted">
              <div>
                <div className="text-ink-primary font-bold uppercase text-[10px]">
                  Check-In &amp; Check-Out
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
                  Pay Online (Card, Bank Transfer, or USSD)
                  {branch.policies.allowPayAtHotel !== false ? ' or Pay at Hotel' : ''}.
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
