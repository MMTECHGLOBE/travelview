'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Loader2 } from 'lucide-react';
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
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-3 text-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center w-12 h-12 rounded-lg bg-surface-card border border-surface-border font-semibold text-base text-ink-primary overflow-hidden hover:border-brand-action transition-colors duration-150 ease-out"
          >
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain bg-white p-1"
              />
            ) : (
              <span>{settings.monogram || 'TV'}</span>
            )}
          </Link>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
              Sign in to {settings.websiteName}
            </h1>
            <p className="text-sm text-ink-muted">
              Enter your email and password to continue.
            </p>
          </div>
        </div>

        <div className="bg-surface-card border border-surface-border rounded-lg p-6 space-y-5">
          {(errorMsg || authError) && (
            <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{errorMsg || authError}</span>
            </div>
          )}

          <form onSubmit={handleSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-medium text-ink-primary">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@travelviewhotel.com"
                className="w-full h-10 bg-surface-card border border-surface-border rounded-md px-3 text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-1 focus:ring-brand-action transition-colors duration-150 ease-out"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-medium text-ink-primary">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full h-10 bg-surface-card border border-surface-border rounded-md px-3 text-sm text-ink-primary placeholder:text-ink-muted/60 focus:outline-none focus:border-brand-action focus:ring-1 focus:ring-brand-action transition-colors duration-150 ease-out"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-10 px-4 rounded-md bg-brand-action text-ink-inverse font-medium text-sm hover:bg-brand-action-hover disabled:opacity-50 transition-colors duration-150 ease-out flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign in</span>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-surface-border space-y-2 text-center text-xs text-ink-muted">
            <p>Staff access is provisioned by branch managers or head office.</p>
            <p>
              Guest booking?{' '}
              <Link
                href="/signup"
                className="text-brand-action hover:text-brand-action-hover font-medium hover:underline"
              >
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
