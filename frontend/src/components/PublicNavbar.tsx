'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { Branch } from '@travelview/shared';
import { fetchPublicBranches } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';

const FALLBACK_NAV_BRANCHES = [
  { slug: 'damaturu', label: 'Damaturu' },
  { slug: 'gombe', label: 'Gombe' },
];

export function PublicNavbar() {
  const { user, staffProfile } = useAuth();
  const { settings } = useSiteSettings();
  const [open, setOpen] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);

  useEffect(() => {
    fetchPublicBranches()
      .then((list) => setBranches(list))
      .catch(() => {});
  }, []);

  const navBranches =
    branches.length > 0
      ? branches.map((b) => ({
          slug: b.slug,
          label: b.name.replace(/\s+Branch$/i, ''),
          fullName: b.name,
        }))
      : FALLBACK_NAV_BRANCHES.map((b) => ({ ...b, fullName: `${b.label} Branch` }));

  return (
    <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-white/95 backdrop-blur-md border-b border-stone-200/80 text-[#091E32]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3.5 min-w-0 group">
          {settings.logoUrl ? (
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-white border border-stone-200/80 flex items-center justify-center flex-shrink-0 overflow-hidden p-0.5">
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-[#091E32] flex items-center justify-center font-serif font-semibold text-white text-lg flex-shrink-0">
              {settings.monogram || 'TV'}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-serif font-semibold text-base sm:text-lg tracking-[0.12em] leading-none truncate uppercase text-[#091E32]">
              {settings.websiteName}
            </div>
            <div className="text-[9px] uppercase tracking-[0.26em] text-stone-500 mt-1.5 truncate">
              {settings.tagline}
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-7 text-[11px] font-semibold uppercase tracking-[0.2em] text-stone-600">
          <Link href="/" className="hover:text-[#091E32] transition">
            Home
          </Link>
          {navBranches.map((b) => (
            <Link
              key={b.slug}
              href={`/branches/${b.slug}`}
              className="hover:text-[#091E32] transition whitespace-nowrap"
            >
              {b.label}
            </Link>
          ))}
          <Link href="/#business-events" className="hover:text-[#091E32] transition whitespace-nowrap">
            Events
          </Link>
          <Link href="/manage-booking" className="hover:text-[#091E32] transition whitespace-nowrap">
            Manage Booking
          </Link>
          {user && !staffProfile && (
            <Link href="/my-bookings" className="hover:text-[#091E32] transition whitespace-nowrap">
              My Stays
            </Link>
          )}
        </nav>

        {/* Desktop Reserve CTA */}
        <div className="hidden md:flex items-center">
          <Link
            href={`/branches/${navBranches[0]?.slug || 'damaturu'}`}
            className="px-5 py-2.5 border border-[#091E32] text-[#091E32] text-[10px] font-semibold uppercase tracking-[0.22em] hover:bg-[#091E32] hover:text-white transition whitespace-nowrap"
          >
            Reserve a Room
          </Link>
        </div>

        {/* Mobile Menu Button */}
        <div className="md:hidden flex items-center">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="p-2.5 border border-stone-200 text-[#091E32] hover:bg-stone-50 min-w-[42px] min-h-[42px] flex items-center justify-center"
            aria-label="Toggle Menu"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {open && (
        <div className="md:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-1">
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="block px-3 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#091E32] hover:bg-stone-50 border-b border-stone-100"
          >
            Home
          </Link>
          {navBranches.map((b) => (
            <Link
              key={b.slug}
              href={`/branches/${b.slug}`}
              onClick={() => setOpen(false)}
              className="block px-3 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#091E32] hover:bg-stone-50 border-b border-stone-100"
            >
              {b.fullName}
            </Link>
          ))}
          <Link
            href="/#business-events"
            onClick={() => setOpen(false)}
            className="block px-3 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#091E32] hover:bg-stone-50 border-b border-stone-100"
          >
            Business &amp; Events
          </Link>
          <Link
            href="/manage-booking"
            onClick={() => setOpen(false)}
            className="block px-3 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#091E32] hover:bg-stone-50"
          >
            Manage Booking
          </Link>
          {user && !staffProfile && (
            <div className="pt-2">
              <Link
                href="/my-bookings"
                onClick={() => setOpen(false)}
                className="block w-full py-3 text-center bg-[#091E32] text-white text-xs font-semibold uppercase tracking-[0.18em]"
              >
                View My Bookings
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
