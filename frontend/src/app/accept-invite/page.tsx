'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  acceptStaffInvite,
  fetchInviteDetails,
  InvitePreviewResponse,
} from '@/lib/api';
import { setAuthToken } from '@/lib/auth-token';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';

function AcceptInviteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const { refreshMe } = useAuth();
  const { settings } = useSiteSettings();

  const [inviteInfo, setInviteInfo] = useState<InvitePreviewResponse | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activated, setActivated] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadInvite = async () => {
      if (!token) {
        setLoadingInvite(false);
        return;
      }
      try {
        const preview = await fetchInviteDetails(token);
        if (active) setInviteInfo(preview);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'This invitation link is invalid or has expired.'
          );
        }
      } finally {
        if (active) setLoadingInvite(false);
      }
    };
    loadInvite();
    return () => {
      active = false;
    };
  }, [token]);

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < 6) {
      setErrorMsg('Please choose a password with at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter carefully.');
      return;
    }

    setSubmitting(true);
    try {
      const { token: jwtToken, me } = await acceptStaffInvite(token, password);
      setAuthToken(jwtToken);
      await refreshMe(jwtToken);

      setActivated(true);
      setTimeout(() => {
        router.replace(me.defaultDashboard);
      }, 1400);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save password. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInvite) {
    return (
      <div className="min-h-screen bg-surface-canvas flex flex-col text-ink-primary">
        <header className="w-full px-4 sm:px-8 pt-5 pb-2">
          <Link href="/" className="inline-flex items-center gap-3 min-w-0">
            {settings.logoUrl ? (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white border border-surface-border flex items-center justify-center flex-shrink-0 overflow-hidden p-1 shadow-sm">
                <img
                  src={settings.logoUrl}
                  alt={settings.websiteName}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#091E32] flex items-center justify-center font-serif font-semibold text-white text-base flex-shrink-0 shadow-sm">
                {settings.monogram || 'TV'}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-serif font-semibold text-sm sm:text-base tracking-[0.12em] leading-none truncate uppercase text-ink-primary">
                {settings.websiteName}
              </div>
              <div className="text-[9px] uppercase tracking-[0.24em] text-ink-muted mt-1 truncate">
                {settings.tagline}
              </div>
            </div>
          </Link>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <Loader2 className="w-8 h-8 animate-spin text-brand-action" />
          <p className="mt-3 text-xs text-ink-muted">Loading your staff invitation...</p>
        </div>
      </div>
    );
  }

  const firstName = inviteInfo?.fullName?.split(' ')[0] || 'Team Member';

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col text-ink-primary">
      <header className="w-full px-4 sm:px-8 pt-5 pb-2">
        <Link href="/" className="inline-flex items-center gap-3 min-w-0">
          {settings.logoUrl ? (
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white border border-surface-border flex items-center justify-center flex-shrink-0 overflow-hidden p-1 shadow-sm">
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#091E32] flex items-center justify-center font-serif font-semibold text-white text-base flex-shrink-0 shadow-sm">
              {settings.monogram || 'TV'}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-serif font-semibold text-sm sm:text-base tracking-[0.12em] leading-none truncate uppercase text-ink-primary">
              {settings.websiteName}
            </div>
            <div className="text-[9px] uppercase tracking-[0.24em] text-ink-muted mt-1 truncate">
              {settings.tagline}
            </div>
          </div>
        </Link>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-action-subtle border border-brand-action/30 text-[11px] font-semibold text-brand-action">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Welcome to {settings.websiteName}</span>
          </div>

          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-ink-primary">
            Welcome to the Team, {firstName}!
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted max-w-sm mx-auto leading-relaxed">
            Welcome! Create a password below to set up your staff account and get started.
          </p>
        </div>

        <div className="bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
          {!inviteInfo ? (
            <div className="space-y-4 text-center">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2.5 text-left">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>
                  {errorMsg ||
                    'This invite link has expired or was already used. Ask your manager to send a new one.'}
                </span>
              </div>
              <Link
                href="/login"
                className="w-full py-3 rounded-xl bg-brand-action text-ink-inverse font-bold text-sm hover:bg-brand-action-hover transition flex items-center justify-center gap-2 shadow-sm"
              >
                <span>Go to Staff Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : activated ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="font-serif text-lg font-bold text-ink-primary">
                Your Account is Ready!
              </h2>
              <p className="text-xs text-ink-muted">
                Taking you to your dashboard...
              </p>
            </div>
          ) : (
            <>
              <div className="p-3.5 rounded-xl bg-surface-canvas border border-surface-border space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Your Email</span>
                  <span className="font-semibold text-ink-primary">{inviteInfo.email}</span>
                </div>
                {inviteInfo.roleLabel && (
                  <div className="flex items-center justify-between">
                    <span className="text-ink-muted flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-brand-action" /> Your Role
                    </span>
                    <span className="font-bold text-brand-action">
                      {inviteInfo.roleLabel}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-brand-action" /> Branch
                  </span>
                  <span className="font-semibold text-ink-primary">
                    {inviteInfo.branchName || 'Corporate HQ'}
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Create Your Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full pl-10 pr-10 py-3 rounded-xl border border-surface-border bg-surface-card text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand-action focus:border-transparent"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-surface-border bg-surface-card text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand-action focus:border-transparent"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-brand-action text-ink-inverse font-bold text-sm hover:bg-brand-action-hover disabled:opacity-50 transition flex items-center justify-center gap-2 shadow-sm"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Save Password &amp; Sign In</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface-canvas flex flex-col items-center justify-center px-4 text-ink-primary">
          <Loader2 className="w-8 h-8 animate-spin text-brand-action" />
        </div>
      }
    >
      <AcceptInviteContent />
    </Suspense>
  );
}
