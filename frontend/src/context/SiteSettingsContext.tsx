'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_SITE_SETTINGS, SiteSettingsConfig, normalizeSiteSettings } from '@travelview/shared';
import { fetchSiteSettings } from '@/lib/api';

const SETTINGS_CACHE_KEY = 'tv_live_site_settings_v1';

interface SiteSettingsContextValue {
  settings: SiteSettingsConfig;
  loading: boolean;
  hydrated: boolean;
  refreshSettings: () => Promise<void>;
  setSettingsState: (next: SiteSettingsConfig) => void;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue>({
  settings: DEFAULT_SITE_SETTINGS,
  loading: false,
  hydrated: false,
  refreshSettings: async () => {},
  setSettingsState: () => {},
});

function readCachedSettings(): SiteSettingsConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    return normalizeSiteSettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeCachedSettings(settings: SiteSettingsConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // If full settings exceed localStorage quota (large inline data URIs), cache core brand & hero fields
    try {
      const compact: Partial<SiteSettingsConfig> = {
        websiteName: settings.websiteName,
        tagline: settings.tagline,
        monogram: settings.monogram,
        logoUrl: settings.logoUrl,
        heroBadge: settings.heroBadge,
        heroHeadline: settings.heroHeadline,
        heroSubheadline: settings.heroSubheadline,
        heroImageUrl: settings.heroImageUrl,
        heroCtaText: settings.heroCtaText,
        branchesEyebrow: settings.branchesEyebrow,
        branchesHeading: settings.branchesHeading,
      };
      window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota restrictions
    }
  }
}

export function SiteSettingsProvider({
  initialSettings = null,
  children,
}: {
  initialSettings?: SiteSettingsConfig | null;
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState<SiteSettingsConfig>(() =>
    initialSettings ? normalizeSiteSettings(initialSettings) : DEFAULT_SITE_SETTINGS
  );
  const [hydrated, setHydrated] = useState<boolean>(Boolean(initialSettings));
  const [loading, setLoading] = useState<boolean>(!initialSettings);

  // Immediately hydrate from browser cache if SSR did not provide settings
  useEffect(() => {
    if (initialSettings) {
      writeCachedSettings(normalizeSiteSettings(initialSettings));
      if (typeof document !== 'undefined' && initialSettings.websiteName) {
        document.title = `${initialSettings.websiteName} — ${initialSettings.tagline}`;
      }
      return;
    }

    const cached = readCachedSettings();
    if (cached) {
      setSettings(cached);
      setHydrated(true);
      if (typeof document !== 'undefined' && cached.websiteName) {
        document.title = `${cached.websiteName} — ${cached.tagline}`;
      }
    }
  }, [initialSettings]);

  const refreshSettings = useCallback(async () => {
    try {
      const live = normalizeSiteSettings(await fetchSiteSettings());
      setSettings(live);
      setHydrated(true);
      writeCachedSettings(live);
      if (typeof document !== 'undefined' && live.websiteName) {
        document.title = `${live.websiteName} — ${live.tagline}`;
      }
    } catch {
      // Mark hydrated so the UI still displays cleanly if API is unreachable
      setHydrated(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const setSettingsState = useCallback((next: SiteSettingsConfig) => {
    const normalized = normalizeSiteSettings(next);
    setSettings(normalized);
    setHydrated(true);
    writeCachedSettings(normalized);
    if (typeof document !== 'undefined' && normalized.websiteName) {
      document.title = `${normalized.websiteName} — ${normalized.tagline}`;
    }
  }, []);

  return (
    <SiteSettingsContext.Provider
      value={{
        settings,
        loading,
        hydrated,
        refreshSettings,
        setSettingsState,
      }}
    >
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings(): SiteSettingsContextValue {
  return useContext(SiteSettingsContext);
}
