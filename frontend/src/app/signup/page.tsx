'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, Lock, Mail, Phone, User } from 'lucide-react';
import { authRegister } from '@/lib/api';
import { setAuthToken } from '@/lib/auth-token';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';

/**
 * Public Guest Registration ONLY.
 * Strictly creates a Supabase Auth customer user; NEVER inserts into `staff_profiles`.
 */
export default function CustomerSignupPage() {
  const router = useRouter();
  const { refreshMe } = useAuth();
  const { settings } = useSiteSettings();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const { token } = await authRegister(
        fullName.trim(),
        email.trim().toLowerCase(),
        password
      );
      setAuthToken(token);
      await refreshMe(token);
      setSuccessMsg('Your account is ready! Taking you to the home page...');
      setTimeout(() => router.replace('/'), 800);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create guest account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col items-center justify-center px-4 py-12 text-ink-primary">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2.5">
          <Link
            href="/"
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white border border-surface-border font-serif font-bold text-2xl text-[#091E32] shadow-md overflow-hidden hover:border-brand-action transition"
          >
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain bg-white p-1.5"
              />
            ) : (
              <span>{settings.monogram || 'TV'}</span>
            )}
          </Link>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-ink-primary">
            Create Guest Account
          </h1>
          <p className="text-xs text-ink-muted max-w-xs mx-auto">
            See all your bookings in one place and book faster at any of our hotels.
          </p>
        </div>

        <div className="bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
          <div className="h-0.5 w-16 mx-auto bg-brand-action/60 rounded-full" />

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-brand-action-subtle border border-brand-action/35 text-ink-primary text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-brand-action flex-shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSignup} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[11px] uppercase tracking-wider text-ink-primary font-bold">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-brand-action absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Amina Mohammed"
                  className="w-full bg-surface-canvas border border-surface-border rounded-xl pl-10 pr-4 py-3 text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:bg-surface-card focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] uppercase tracking-wider text-ink-primary font-bold">
                Phone / WhatsApp
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-brand-action absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+234 803 000 0000"
                  className="w-full bg-surface-canvas border border-surface-border rounded-xl pl-10 pr-4 py-3 text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:bg-surface-card focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] uppercase tracking-wider text-ink-primary font-bold">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-brand-action absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="guest@example.com"
                  className="w-full bg-surface-canvas border border-surface-border rounded-xl pl-10 pr-4 py-3 text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:bg-surface-card focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] uppercase tracking-wider text-ink-primary font-bold">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-brand-action absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full bg-surface-canvas border border-surface-border rounded-xl pl-10 pr-4 py-3 text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:bg-surface-card focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-brand-action text-ink-inverse font-bold text-xs uppercase tracking-wider hover:bg-brand-action-hover disabled:opacity-50 transition flex items-center justify-center gap-2 shadow-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <span>Create Guest Account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <p className="text-center text-xs text-ink-muted pt-3 border-t border-surface-border">
            Already have an account?{' '}
            <Link
              href="/login"
              className="text-brand-action hover:text-brand-action-hover font-semibold hover:underline"
            >
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
