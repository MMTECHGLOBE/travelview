'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  ChefHat,
  DoorOpen,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Palette,
  Receipt,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { ROLE_LABELS, StaffRole } from '@citystar/shared';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { useTheme } from '@/context/ThemeContext';

interface NavLink {
  label: string;
  href: string;
  roles: StaffRole[];
  icon: React.ComponentType<{ className?: string }>;
}

const DASHBOARD_LINKS: NavLink[] = [
  {
    label: 'Corporate HQ',
    href: '/dashboard/corporate',
    roles: ['super_admin', 'corporate_viewer'],
    icon: LayoutDashboard,
  },
  {
    label: 'Website & Brand CMS',
    href: '/dashboard/branding',
    roles: ['super_admin'],
    icon: Palette,
  },
  {
    label: 'Branch Operations',
    href: '/dashboard/branch',
    roles: ['super_admin', 'branch_manager'],
    icon: Building2,
  },
  {
    label: 'Front Desk',
    href: '/dashboard/front-desk',
    roles: ['super_admin', 'branch_manager', 'front_desk'],
    icon: DoorOpen,
  },
  {
    label: 'Housekeeping',
    href: '/dashboard/housekeeping',
    roles: ['super_admin', 'branch_manager', 'housekeeping'],
    icon: Sparkles,
  },
  {
    label: 'Accounts & Finance',
    href: '/dashboard/accounts',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager', 'accounts'],
    icon: Receipt,
  },
  {
    label: 'Kitchen & Ops',
    href: '/dashboard/kitchen',
    roles: ['super_admin', 'branch_manager', 'kitchen', 'procurement', 'food_and_beverage'],
    icon: ChefHat,
  },
];

interface DashboardShellProps {
  title: string;
  subtitle?: string;
  allowedRoles: StaffRole[];
  children: React.ReactNode;
}

export function DashboardShell({
  title,
  subtitle,
  allowedRoles,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, staffProfile, defaultDashboard, loading, signOut } = useAuth();
  const { settings } = useSiteSettings();
  const { theme, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!staffProfile) {
      router.replace('/');
      return;
    }
    if (!allowedRoles.includes(staffProfile.role)) {
      router.replace(defaultDashboard);
    }
  }, [loading, user, staffProfile, allowedRoles, defaultDashboard, router]);

  if (loading || !user || !staffProfile || !allowedRoles.includes(staffProfile.role)) {
    return (
      <div className="min-h-screen bg-surface-canvas flex flex-col items-center justify-center gap-3 text-ink-primary">
        <Loader2 className="w-8 h-8 animate-spin text-brand-action" />
        <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
          Verifying Workspace Clearance...
        </span>
      </div>
    );
  }

  const visibleLinks = DASHBOARD_LINKS.filter((item) => item.roles.includes(staffProfile.role));

  const handleLogout = async () => {
    await signOut();
    router.replace('/login');
  };

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col md:flex-row">
      {/* Mobile Overlay */}
      {drawerOpen && (
        <div
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-brand-navy/60 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`${
          drawerOpen ? 'fixed inset-y-0 left-0 z-50 w-72 flex' : 'hidden'
        } md:flex md:w-64 flex-col bg-surface-card border-r border-surface-border flex-shrink-0`}
      >
        <div className="p-5 border-b border-surface-border flex items-center justify-between">
          <Link href={defaultDashboard} className="flex items-center gap-3 min-w-0">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-12 h-12 rounded-xl object-contain bg-white border border-surface-border p-0.5 flex-shrink-0 shadow-sm"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-brand-navy text-ink-inverse font-serif font-bold text-lg flex items-center justify-center flex-shrink-0 shadow-sm">
                {settings.monogram || 'TV'}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-sm text-ink-primary leading-tight truncate">
                {settings.websiteName}
              </div>
              <div className="text-[11px] text-ink-muted truncate max-w-[140px]">
                {staffProfile.branch ? staffProfile.branch.name : 'Corporate HQ (Abuja)'}
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="md:hidden p-2 rounded-lg text-ink-muted hover:bg-surface-canvas"
            aria-label="Close Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-4 flex-1 space-y-1">
          {visibleLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                  active
                    ? 'bg-brand-action text-ink-inverse shadow-sm'
                    : 'text-ink-muted hover:bg-surface-canvas hover:text-ink-primary'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-ink-inverse' : 'text-brand-action'}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-surface-border bg-surface-canvas">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-ink-primary truncate">
                {staffProfile.fullName}
              </div>
              <div className="text-[11px] text-brand-action font-semibold truncate">
                {ROLE_LABELS[staffProfile.role]}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="p-2 rounded-lg text-ink-muted hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-surface-card border-b border-surface-border px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden p-2 rounded-xl text-ink-muted hover:bg-surface-canvas"
              aria-label="Open Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-ink-primary truncate">{title}</h1>
              {subtitle && <p className="text-xs text-ink-muted truncate">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              className="p-2 rounded-xl border border-surface-border bg-surface-canvas text-ink-primary hover:border-brand-action hover:text-brand-action transition"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-brand-action-subtle text-brand-action border border-brand-action/30">
              {staffProfile.branch ? `${staffProfile.branch.name} (${staffProfile.branch.state})` : 'Global HQ Clearance'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">{children}</main>
      </div>
    </div>
  );
}
