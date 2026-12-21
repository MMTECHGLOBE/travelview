'use client';

import React from 'react';
import Link from 'next/link';
import { useSiteSettings } from '@/context/SiteSettingsContext';

export function PublicFooter() {
  const { settings } = useSiteSettings();

  return (
    <footer className="bg-white border-t border-slate-200 text-[#1A1F24] text-xs">
      <div className="max-w-5xl mx-auto px-4 py-14 space-y-12">
        {/* Centered Editorial Brand Mark */}
        <div className="flex flex-col items-center text-center space-y-3">
          {settings.logoUrl ? (
            <div className="w-16 h-16 rounded-xl bg-white p-1 border border-slate-200 flex items-center justify-center shadow-sm overflow-hidden">
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-xl bg-[#091E32] text-white font-serif font-bold text-xl flex items-center justify-center shadow-sm">
              {settings.monogram || 'TV'}
            </div>
          )}
          <div className="font-serif text-xl tracking-[0.2em] uppercase text-[#091E32]">
            {settings.websiteName}
          </div>
        </div>

        {/* 3 Clean Columns */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 text-left">
          <div className="space-y-2.5">
            <div className="font-bold uppercase tracking-[0.2em] text-[10px] text-[#091E32]">
              Our Addresses
            </div>
            <p className="text-slate-600 leading-relaxed">
              <strong>Damaturu:</strong> Plot 37 NEP/85 GRA Residential Layout, Damaturu, Yobe State.
            </p>
            <p className="text-slate-600 leading-relaxed">
              <strong>Gombe:</strong> No. 3 Alkaleri Road, New GRA, Gombe State.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="font-bold uppercase tracking-[0.2em] text-[10px] text-[#091E32]">
              Bookings &amp; Contact
            </div>
            <p className="text-slate-600">Damaturu Desk: +234 903 338 8912</p>
            {settings.whatsappNumber && (
              <p className="text-slate-600">WhatsApp: {settings.whatsappNumber}</p>
            )}
            <p className="text-slate-600">Phone: {settings.contactPhone}</p>
            <p className="text-slate-600">{settings.contactEmail}</p>
          </div>

          <div className="space-y-2.5">
            <div className="font-bold uppercase tracking-[0.2em] text-[10px] text-[#091E32]">
              Our Hotels
            </div>
            <ul className="space-y-2 font-medium text-[#091E32]">
              <li>
                <Link href="/branches/damaturu" className="hover:text-[#166970] transition">
                  Damaturu Branch
                </Link>
              </li>
              <li>
                <Link href="/branches/gombe" className="hover:text-[#166970] transition">
                  Gombe Branch
                </Link>
              </li>
              <li>
                <Link href="/manage-booking" className="hover:text-[#166970] transition">
                  Manage Bookings
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500">
          <div>
            &copy; {new Date().getFullYear()} {settings.copyrightText} • RC: 8427184
          </div>
          <div className="flex items-center gap-5">
            <Link href="/" className="hover:text-[#091E32] transition">Home</Link>
            <Link href="/branches/damaturu" className="hover:text-[#091E32] transition">Damaturu</Link>
            <Link href="/branches/gombe" className="hover:text-[#091E32] transition">Gombe</Link>
            <Link href="/manage-booking" className="hover:text-[#091E32] transition">Manage Booking</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
