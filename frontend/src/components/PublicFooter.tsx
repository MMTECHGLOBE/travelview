'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Branch } from '@travelview/shared';
import { fetchPublicBranches } from '@/lib/api';
import { useSiteSettings } from '@/context/SiteSettingsContext';

export function PublicFooter() {
  const { settings } = useSiteSettings();
  const [branches, setBranches] = useState<Branch[]>([]);

  useEffect(() => {
    fetchPublicBranches()
      .then((list) => setBranches(list))
      .catch(() => {});
  }, []);

  const branchLinks =
    branches.length > 0
      ? branches
      : [
          {
            id: 'dmt',
            slug: 'damaturu',
            name: 'Damaturu Branch',
            address: 'Plot 37 NEP/85 GRA Residential Layout, Damaturu, Yobe State.',
          },
          {
            id: 'gmb',
            slug: 'gombe',
            name: 'Gombe Branch',
            address: 'No. 3 Alkaleri Road, New GRA, Gombe State.',
          },
        ];

  return (
    <footer className="bg-white border-t border-stone-200 text-[#1A1F24] text-xs">
      <div className="max-w-5xl mx-auto px-4 py-14 space-y-12">
        {/* Centered Editorial Brand Mark */}
        <div className="flex flex-col items-center text-center space-y-3">
          {settings.logoUrl ? (
            <div className="w-16 h-16 rounded-lg bg-white p-1 border border-stone-200 flex items-center justify-center overflow-hidden">
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-lg bg-[#091E32] text-white font-serif font-semibold text-xl flex items-center justify-center">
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
            {branchLinks.map((b) => (
              <p key={b.id} className="text-stone-600 leading-relaxed">
                <strong>{b.name.replace(/\s+Branch$/i, '')}:</strong> {b.address}
              </p>
            ))}
          </div>

          <div className="space-y-2.5">
            <div className="font-bold uppercase tracking-[0.2em] text-[10px] text-[#091E32]">
              Reservations
            </div>
            <p className="text-stone-600">Damaturu Desk: +234 903 338 8912</p>
            {settings.whatsappNumber && (
              <p className="text-stone-600">WhatsApp: {settings.whatsappNumber}</p>
            )}
            <p className="text-stone-600">Phone: {settings.contactPhone}</p>
            <p className="text-stone-600">{settings.contactEmail}</p>
          </div>

          <div className="space-y-2.5">
            <div className="font-bold uppercase tracking-[0.2em] text-[10px] text-[#091E32]">
              Our Properties
            </div>
            <ul className="space-y-2 font-medium text-[#091E32]">
              {branchLinks.map((b) => (
                <li key={b.id}>
                  <Link href={`/branches/${b.slug}`} className="hover:text-[#166970] transition">
                    {b.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/manage-booking" className="hover:text-[#166970] transition">
                  Manage Bookings
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="pt-6 border-t border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-stone-500">
          <div>
            &copy; {new Date().getFullYear()} {settings.copyrightText} • RC: 8427184
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/" className="hover:text-[#091E32] transition">Home</Link>
            {branchLinks.map((b) => (
              <Link
                key={b.id}
                href={`/branches/${b.slug}`}
                className="hover:text-[#091E32] transition"
              >
                {b.name.replace(/\s+Branch$/i, '')}
              </Link>
            ))}
            <Link href="/manage-booking" className="hover:text-[#091E32] transition">
              Manage Booking
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
