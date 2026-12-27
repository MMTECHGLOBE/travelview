'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'travelview_pwa_prompt_dismissed_at';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function isDismissedRecently(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Register Service Worker cleanly
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => {
          // Non-blocking if browser restricts service workers
        });
    }

    // 2. Skip install prompt if already running as installed standalone app or recently dismissed
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    if (isStandalone || isDismissedRecently()) {
      return;
    }

    // 3. Detect Android / Desktop Chromium install prompt
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    // 4. Detect iOS Safari (which doesn't fire beforeinstallprompt)
    const ua = window.navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua);
    const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
    if (isIos && isSafari) {
      setShowIosTip(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const dismissPrompt = () => {
    setDeferredPrompt(null);
    setShowIosTip(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors in private mode
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      } else {
        dismissPrompt();
      }
    } catch {
      dismissPrompt();
    } finally {
      setInstalling(false);
    }
  };

  if (!deferredPrompt && !showIosTip) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 max-w-sm rounded-2xl bg-[#0D3127] text-white border border-[#E5C98B]/30 shadow-2xl px-4 py-3.5 flex items-center gap-3">
      <img
        src="/icons/icon-192x192.png?v=2"
        alt="Travel View App"
        className="w-10 h-10 rounded-xl shrink-0 border border-[#E5C98B]/40 bg-white object-contain"
      />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-white">Install Travel View App</div>
        {deferredPrompt ? (
          <p className="text-[11px] text-white/80 leading-snug mt-0.5">
            Add to your home screen for quick access to bookings &amp; dashboards.
          </p>
        ) : (
          <p className="text-[11px] text-white/80 leading-snug mt-0.5">
            Tap <Share className="w-3 h-3 inline -mt-0.5 mx-0.5 text-[#E5C98B]" /> Share, then{' '}
            <strong className="text-white">Add to Home Screen</strong>.
          </p>
        )}
      </div>

      {deferredPrompt && (
        <button
          type="button"
          disabled={installing}
          onClick={handleInstallClick}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E5C98B] text-[#0D3127] text-xs font-bold hover:bg-[#F2DCAA] disabled:opacity-60 transition"
        >
          <Download className="w-3.5 h-3.5" />
          Install
        </button>
      )}

      <button
        type="button"
        onClick={dismissPrompt}
        aria-label="Dismiss install banner"
        className="shrink-0 p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
