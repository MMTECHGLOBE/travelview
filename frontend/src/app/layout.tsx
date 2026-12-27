import type { Metadata, Viewport } from 'next';
import { Outfit, Playfair_Display } from 'next/font/google';
import { normalizeSiteSettings, SiteSettingsConfig } from '@travelview/shared';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { SiteSettingsProvider } from '@/context/SiteSettingsContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { PwaManager } from '@/components/PwaManager';

export const dynamic = 'force-dynamic';

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#0D3127',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  applicationName: 'Travel View Hotel',
  title: 'Travel View Hotel — Comfortable Stays Across Nigeria',
  description:
    'Book clean, comfortable hotel rooms in Damaturu, Gombe, and other Travel View Hotel locations across Nigeria.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Travel View',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192x192.png?v=2', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512x512.png?v=2', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/icons/icon-192x192.png?v=2'],
    apple: [
      { url: '/apple-touch-icon.png?v=2', sizes: '180x180', type: 'image/png' },
      { url: '/icons/apple-touch-icon.png?v=2', sizes: '180x180', type: 'image/png' },
    ],
  },
};

async function loadInitialSiteSettings(): Promise<SiteSettingsConfig | null> {
  const apiBase = (
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    (process.env.NODE_ENV === 'production'
      ? 'https://w5g2wty6t5mku3pjdnpu3dzf.37.27.152.61.sslip.io'
      : 'http://localhost:10000')
  ).replace(/\/+$/, '');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(`${apiBase}/api/settings`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { success?: boolean; data?: unknown };
    if (!payload?.success || !payload.data) return null;
    return normalizeSiteSettings(payload.data);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialSettings = await loadInitialSiteSettings();

  return (
    <html lang="en" suppressHydrationWarning className={`${outfit.variable} ${playfair.variable}`}>
      <body className="font-sans min-h-screen bg-surface-canvas text-ink-primary">
        <ThemeProvider>
          <ErrorBoundary>
            <SiteSettingsProvider initialSettings={initialSettings}>
              <AuthProvider>
                {children}
                <PwaManager />
              </AuthProvider>
            </SiteSettingsProvider>
          </ErrorBoundary>
        </ThemeProvider>
      </body>
    </html>
  );
}
