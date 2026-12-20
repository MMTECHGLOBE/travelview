'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  ChefHat,
  ClipboardCheck,
  DoorOpen,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Sun,
  UserCircle,
  X,
} from 'lucide-react';
import { ROLE_LABELS, STAFF_ROLES, StaffRole } from '@citystar/shared';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { useTheme } from '@/context/ThemeContext';

interface NavLink {
  label: string;
  href: string;
  group: 'Organization' | 'Operations' | 'Account';
  roles: StaffRole[];
  icon: React.ComponentType<{ className?: string }>;
}

const DASHBOARD_LINKS: NavLink[] = [
  {
    label: 'Corporate HQ',
    href: '/dashboard/corporate',
    group: 'Organization',
    roles: ['super_admin', 'corporate_viewer'],
    icon: LayoutDashboard,
  },
  {
    label: 'Website & Brand CMS',
    href: '/dashboard/branding',
    group: 'Organization',
    roles: ['super_admin'],
    icon: Palette,
  },
  {
    label: 'Branch Operations',
    href: '/dashboard/branch',
    group: 'Operations',
    roles: ['super_admin', 'branch_manager'],
    icon: Building2,
  },
  {
    label: 'Front Desk',
    href: '/dashboard/front-desk',
    group: 'Operations',
    roles: ['super_admin', 'branch_manager', 'front_desk'],
    icon: DoorOpen,
  },
  {
    label: 'Housekeeping',
    href: '/dashboard/housekeeping',
    group: 'Operations',
    roles: ['super_admin', 'branch_manager', 'housekeeping'],
    icon: ClipboardCheck,
  },
  {
    label: 'Accounts & Finance',
    href: '/dashboard/accounts',
    group: 'Operations',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager', 'accounts'],
    icon: Receipt,
  },
  {
    label: 'Kitchen & Ops',
    href: '/dashboard/kitchen',
    group: 'Operations',
    roles: ['super_admin', 'branch_manager', 'kitchen', 'procurement', 'food_and_beverage'],
    icon: ChefHat,
  },
  {
    label: 'My Profile',
    href: '/dashboard/profile',
    group: 'Account',
    roles: [...STAFF_ROLES],
    icon: UserCircle,
  },
];

const NAV_GROUPS: Array<NavLink['group']> = ['Organization', 'Operations', 'Account'];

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
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem('tv_sidebar_collapsed') === '1') {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('tv_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  if (loading || !user || !staffProfile || !allowedRoles.includes(staffProfile.role)) {
    return (
      <div className="min-h-screen bg-surface-canvas flex flex-col items-center justify-center gap-3 text-ink-primary">
        <Loader2 className="w-5 h-5 animate-spin text-brand-action" />
        <span className="text-xs font-medium text-ink-muted">Loading workspace...</span>
      </div>
    );
  }

  const visibleLinks = DASHBOARD_LINKS.filter((item) => item.roles.includes(staffProfile.role));
  const initials = staffProfile.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const handleLogout = async () => {
    await signOut();
    router.replace('/login');
  };

  const renderSidebarInner = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full bg-[#111916] text-neutral-100 select-none border-r border-white/10">
      {/* Hotel Brand Header */}
      <div
        className={`h-16 border-b border-white/10 flex items-center ${
          isCollapsed ? 'justify-center px-3' : 'justify-between px-4'
        }`}
      >
        <Link
          href={defaultDashboard}
          onClick={() => setDrawerOpen(false)}
          className={`flex items-center gap-3 min-w-0 ${isCollapsed ? 'justify-center' : ''}`}
          title={settings.websiteName}
        >
          {settings.logoUrl ? (
            <div className="w-9 h-9 rounded-md bg-white p-1 border border-white/15 flex-shrink-0 flex items-center justify-center overflow-hidden">
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-9 h-9 rounded-md bg-[#14533C] text-white font-semibold text-sm flex items-center justify-center flex-shrink-0">
              {settings.monogram || 'TV'}
            </div>
          )}

          {!isCollapsed && (
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-white leading-tight truncate">
                {settings.websiteName}
              </div>
              <div className="text-[11px] text-neutral-400 truncate mt-0.5">
                {staffProfile.branch ? staffProfile.branch.name : 'Head Office'}
              </div>
            </div>
          )}
        </Link>

        {isMobile && (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition-colors duration-150 ease-out"
            aria-label="Close menu"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
        {NAV_GROUPS.map((group) => {
          const items = visibleLinks.filter((l) => l.group === group);
          if (items.length === 0) return null;

          return (
            <div key={group} className="space-y-0.5">
              {!isCollapsed ? (
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-neutral-500">
                  {group}
                </div>
              ) : (
                <div className="mx-2 my-2 h-px bg-white/10" />
              )}

              {items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    title={isCollapsed ? item.label : undefined}
                    className={`flex items-center ${
                      isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-2.5 py-2'
                    } rounded-md text-[13px] font-medium transition-colors duration-150 ease-out ${
                      active
                        ? 'bg-[#14533C] text-white'
                        : 'text-neutral-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 flex-shrink-0 ${
                        active ? 'text-white' : 'text-neutral-400'
                      }`}
                    />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer: Collapse Toggle & Staff Account */}
      <div className="border-t border-white/10 p-2.5 space-y-2">
        {!isMobile && (
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`w-full flex items-center ${
              isCollapsed ? 'justify-center' : 'justify-between px-2.5'
            } py-1.5 rounded-md text-xs text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors duration-150 ease-out`}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {!isCollapsed && <span>Collapse sidebar</span>}
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}

        <div
          className={`flex items-center ${
            isCollapsed ? 'justify-center flex-col gap-2 py-1' : 'justify-between gap-2 px-2 py-1.5'
          } rounded-md bg-white/[0.04] border border-white/10`}
        >
          <Link
            href="/dashboard/profile"
            onClick={() => setDrawerOpen(false)}
            title="View profile"
            className="flex items-center gap-2.5 min-w-0 group"
          >
            {staffProfile.avatarUrl ? (
              <img
                src={staffProfile.avatarUrl}
                alt={staffProfile.fullName}
                className="w-8 h-8 rounded-md object-cover border border-white/15 flex-shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-md bg-[#14533C] text-white text-xs font-semibold flex items-center justify-center flex-shrink-0">
                {initials || 'TV'}
              </div>
            )}
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate group-hover:underline">
                  {staffProfile.fullName}
                </div>
                <div className="text-[11px] text-neutral-400 truncate">
                  {ROLE_LABELS[staffProfile.role]}
                </div>
              </div>
            )}
          </Link>

          <div className={`flex items-center ${isCollapsed ? 'flex-col gap-1' : 'gap-0.5'}`}>
            <Link
              href="/"
              target="_blank"
              title="Open public website"
              className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition-colors duration-150 ease-out"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-md text-neutral-400 hover:text-red-300 hover:bg-red-500/15 transition-colors duration-150 ease-out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-canvas flex">
      {/* Mobile Slide-Out Drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-opacity duration-150 ease-out ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div onClick={() => setDrawerOpen(false)} className="absolute inset-0 bg-black/50" />
        <aside
          className={`relative z-10 h-full w-64 max-w-[82vw] transform transition-transform duration-150 ease-out ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderSidebarInner(false, true)}
        </aside>
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block sticky top-0 h-screen flex-shrink-0 transition-[width] duration-150 ease-out ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        {renderSidebarInner(collapsed, false)}
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-surface-card border-b border-surface-border px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-md border border-surface-border bg-surface-card text-ink-primary hover:bg-surface-canvas transition-colors duration-150 ease-out"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-ink-primary truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-ink-muted truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            <span className="hidden sm:inline-block text-xs text-ink-muted">
              {staffProfile.branch
                ? `${staffProfile.branch.name}, ${staffProfile.branch.state}`
                : 'All branches'}
            </span>

            <span className="hidden sm:block h-4 w-px bg-surface-border" />

            <Link
              href="/dashboard/profile"
              title="My profile"
              className="flex items-center gap-2 px-2 py-1 rounded-md border border-surface-border bg-surface-card hover:bg-surface-canvas transition-colors duration-150 ease-out"
            >
              {staffProfile.avatarUrl ? (
                <img
                  src={staffProfile.avatarUrl}
                  alt={staffProfile.fullName}
                  className="w-6 h-6 rounded object-cover"
                />
              ) : (
                <span className="w-6 h-6 rounded bg-brand-action text-ink-inverse text-[11px] font-semibold flex items-center justify-center">
                  {initials || 'TV'}
                </span>
              )}
              <span className="hidden md:inline text-xs font-medium text-ink-primary max-w-[120px] truncate">
                {staffProfile.fullName}
              </span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="p-2 rounded-md border border-surface-border bg-surface-card text-ink-muted hover:text-ink-primary hover:bg-surface-canvas transition-colors duration-150 ease-out"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
