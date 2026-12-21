'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, Moon, Search, Sun, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { useTheme } from '@/context/ThemeContext';

export function PublicNavbar() {
  const { user, staffProfile } = useAuth();
  const { settings } = useSiteSettings();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-navy text-ink-inverse shadow-sm">
      <div className="max-w-6xl mx-auto px-4 h-20 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-3.5 min-w-0">
          {settings.logoUrl ? (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white p-0.5 border border-white/25 flex items-center justify-center flex-shrink-0 shadow-md overflow-hidden">
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white border border-white/25 flex items-center justify-center font-serif font-bold text-[#091E32] text-xl flex-shrink-0 shadow-md">
              {settings.monogram || 'TV'}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-serif font-bold text-sm sm:text-base tracking-wide leading-none truncate uppercase text-ink-inverse">
              {settings.websiteName}
            </div>
            <div className="text-[9px] uppercase tracking-[0.22em] text-ink-inverse/70 mt-1 truncate">
              {settings.tagline}
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-ink-inverse/85">
          <Link href="/" className="hover:text-ink-inverse hover:underline underline-offset-4 decoration-brand-action transition">
            Our Hotels
          </Link>
          <Link href="/branches/damaturu" className="hover:text-ink-inverse hover:underline underline-offset-4 decoration-brand-action transition">
            Damaturu
          </Link>
          <Link href="/branches/gombe" className="hover:text-ink-inverse hover:underline underline-offset-4 decoration-brand-action transition">
            Gombe
          </Link>
          <Link href="/manage-booking" className="hover:text-ink-inverse hover:underline underline-offset-4 decoration-brand-action transition inline-flex items-center gap-1">
            <Search className="w-3.5 h-3.5 text-brand-action" /> Manage Bookings
          </Link>
          {user && !staffProfile && (
            <Link href="/my-bookings" className="hover:text-ink-inverse hover:underline underline-offset-4 decoration-brand-action transition">
              My Bookings
            </Link>
          )}
        </nav>

        {/* Actions + Theme Toggle */}
        <div className="hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            className="p-2 rounded-xl border border-white/20 text-ink-inverse/85 hover:text-ink-inverse hover:border-brand-action hover:bg-brand-navy-hover transition"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>

        {/* Mobile Controls */}
        <div className="md:hidden flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            className="p-2 rounded-xl border border-white/20 text-ink-inverse hover:bg-brand-navy-hover min-w-[42px] min-h-[42px] flex items-center justify-center"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="p-2 rounded-xl border border-white/20 text-ink-inverse hover:bg-brand-navy-hover min-w-[42px] min-h-[42px] flex items-center justify-center"
            aria-label="Toggle Menu"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {open && (
        <div className="md:hidden border-t border-white/10 bg-brand-navy-hover px-4 py-4 space-y-2 animate-dropdown-reveal">
          {[
            { label: 'All Branches', href: '/' },
            { label: 'Damaturu Branch', href: '/branches/damaturu' },
            { label: 'Gombe Branch', href: '/branches/gombe' },
            { label: 'Manage Bookings', href: '/manage-booking' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block px-3.5 py-3 rounded-xl text-sm font-medium text-ink-inverse/90 hover:bg-brand-navy"
            >
              {item.label}
            </Link>
          ))}
          {user && !staffProfile && (
            <div className="pt-2 border-t border-white/10">
              <Link
                href="/my-bookings"
                onClick={() => setOpen(false)}
                className="block w-full py-3 text-center rounded-xl bg-brand-action text-ink-inverse text-xs font-bold"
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
