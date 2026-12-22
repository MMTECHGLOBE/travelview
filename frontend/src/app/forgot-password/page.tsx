'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { requestPasswordReset } from '@/lib/api';
import { useSiteSettings } from '@/context/SiteSettingsContext';

export default function ForgotPasswordPage() {
  const { settings } = useSiteSettings();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSentMessage(null);

    try {
      const res = await requestPasswordReset(email.trim().toLowerCase());
      setSentMessage(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send reset link.');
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
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white border border-surface-border font-serif font-bold text-2xl text-[#091E32] shadow-md overflow-hidden"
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
            Reset Staff Password
          </h1>
          <p className="text-xs text-ink-muted max-w-xs mx-auto">
            Enter your work email address and we&apos;ll send a link to set a new password.
          </p>
        </div>

        <div className="bg-surface-card border border-surface-border rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {sentMessage ? (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-sm text-ink-primary leading-relaxed">{sentMessage}</p>
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-brand-action hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-ink-primary font-bold">
                  Work Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-brand-action absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@travelviewhotel.com"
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
                    <span>Sending Reset Link...</span>
                  </>
                ) : (
                  <>
                    <span>Send Reset Link</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="text-center pt-2">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-brand-action transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
