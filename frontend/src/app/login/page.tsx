'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { ApiClientError, authLogin } from '@/lib/api';
import { clearAuthToken, setAuthToken } from '@/lib/auth-token';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';

export default function UnifiedLoginPage() {
  const router = useRouter();
  const { user, defaultDashboard, loading: authLoading, authError, refreshMe } = useAuth();
  const { settings } = useSiteSettings();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace(defaultDashboard);
    }
  }, [authLoading, user, defaultDashboard, router]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const { token, me } = await authLogin(cleanEmail, password);
      setAuthToken(token);
      await refreshMe(token);
      router.replace(me.defaultDashboard);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'STAFF_DEACTIVATED') {
        clearAuthToken();
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
      }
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
            {settings.websiteName} Sign In
          </h1>
          <p className="text-xs text-ink-muted max-w-xs mx-auto">
            Sign in to your guest or staff account. We will take you straight to your page.
          </p>
        </div>

        <div className="bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
          <div className="h-0.5 w-16 mx-auto bg-brand-action/60 rounded-full" />

          {(errorMsg || authError) && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{errorMsg || authError}</span>
            </div>
          )}

          <form onSubmit={handleSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[11px] uppercase tracking-wider text-ink-primary font-bold">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-brand-action absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@travelviewhotel.com"
                  className="w-full bg-surface-canvas border border-surface-border rounded-xl pl-10 pr-4 py-3 text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:bg-surface-card focus:border-brand-action focus:ring-2 focus:ring-brand-action/25 transition"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] uppercase tracking-wider text-ink-primary font-bold">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-[11px] font-semibold text-brand-action hover:text-brand-action-hover hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-brand-action absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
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
                  <span>Signing you in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-surface-border flex flex-col gap-2 text-center text-xs text-ink-muted">
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-action flex-shrink-0" />
              <span>Staff accounts are set up by your manager or head office.</span>
            </p>
            <p>
              New guest?{' '}
              <Link
                href="/signup"
                className="text-brand-action hover:text-brand-action-hover font-semibold hover:underline"
              >
                Create a guest account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
