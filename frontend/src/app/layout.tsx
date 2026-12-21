import type { Metadata } from 'next';
import { Outfit, Playfair_Display } from 'next/font/google';
import { normalizeSiteSettings, SiteSettingsConfig } from '@citystar/shared';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { SiteSettingsProvider } from '@/context/SiteSettingsContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';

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

export const metadata: Metadata = {
  title: 'Travel View Hotel — Multi-Branch Luxury Hospitality',
  description:
    'Reserve luxury room categories across Damaturu, Gombe, and our expanding network of Travel View Hotel properties across Nigeria.',
};

async function loadInitialSiteSettings(): Promise<SiteSettingsConfig | null> {
  const apiBase = (
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    (process.env.NODE_ENV === 'production'
      ? 'https://citystaraccomodation.onrender.com'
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
              <AuthProvider>{children}</AuthProvider>
            </SiteSettingsProvider>
          </ErrorBoundary>
        </ThemeProvider>
      </body>
    </html>
  );
}
