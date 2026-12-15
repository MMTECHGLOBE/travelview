'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  BedDouble,
  CalendarCheck2,
  ChefHat,
  CreditCard,
  DoorOpen,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Sun,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { ROLE_LABELS, StaffRole } from '@citystar/shared';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { useTheme } from '@/context/ThemeContext';

interface NavLink {
  label: string;
  href: string;
  group: 'Command' | 'Guest Operations' | 'Finance & Admin';
  roles: StaffRole[];
  icon: React.ComponentType<{ className?: string }>;
}

const DASHBOARD_LINKS: NavLink[] = [
  {
    label: 'Overview',
    href: '/dashboard/corporate',
    group: 'Command',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager'],
    icon: LayoutDashboard,
  },
  {
    label: 'Reservations',
    href: '/dashboard/reservations',
    group: 'Command',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager', 'front_desk', 'accounts'],
    icon: CalendarCheck2,
  },
  {
    label: 'Front Desk',
    href: '/dashboard/front-desk',
    group: 'Guest Operations',
    roles: ['super_admin', 'branch_manager', 'front_desk'],
    icon: DoorOpen,
  },
  {
    label: 'Room Management',
    href: '/dashboard/branch',
    group: 'Guest Operations',
    roles: ['super_admin', 'branch_manager'],
    icon: BedDouble,
  },
  {
    label: 'Guest Management',
    href: '/dashboard/guests',
    group: 'Guest Operations',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager', 'front_desk'],
    icon: Users,
  },
  {
    label: 'Housekeeping',
    href: '/dashboard/housekeeping',
    group: 'Guest Operations',
    roles: ['super_admin', 'branch_manager', 'housekeeping'],
    icon: Sparkles,
  },
  {
    label: 'Kitchen & F&B',
    href: '/dashboard/kitchen',
    group: 'Guest Operations',
    roles: ['super_admin', 'branch_manager', 'kitchen', 'procurement', 'food_and_beverage'],
    icon: ChefHat,
  },
  {
    label: 'Payments',
    href: '/dashboard/accounts',
    group: 'Finance & Admin',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager', 'accounts'],
    icon: CreditCard,
  },
  {
    label: 'Reports',
    href: '/dashboard/reports',
    group: 'Finance & Admin',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager', 'accounts'],
    icon: BarChart3,
  },
  {
    label: 'Staff',
    href: '/dashboard/staff',
    group: 'Finance & Admin',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager'],
    icon: UserCog,
  },
  {
    label: 'Settings',
    href: '/dashboard/branding',
    group: 'Finance & Admin',
    roles: ['super_admin'],
    icon: Settings,
  },
];

const NAV_GROUPS: Array<NavLink['group']> = ['Command', 'Guest Operations', 'Finance & Admin'];

interface DashboardShellProps {
  title: string;
  subtitle?: string;
  allowedRoles: StaffRole[];
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardShell({
  title,
  subtitle,
  allowedRoles,
  headerActions,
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
      const saved = window.localStorage.getItem('tv_pms_sidebar_collapsed');
      if (saved === '1') setCollapsed(true);
    } catch {
      // Ignore storage access errors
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
        window.localStorage.setItem('tv_pms_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  if (loading || !user || !staffProfile || !allowedRoles.includes(staffProfile.role)) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#071511] flex flex-col items-center justify-center gap-4 text-ink-primary">
        <div className="w-12 h-12 rounded-2xl bg-[#0D3127] border border-[#C5A059]/40 flex items-center justify-center shadow-luxury">
          <Loader2 className="w-5 h-5 animate-spin text-[#C5A059]" />
        </div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-ink-muted">
          Verifying Hospitality Credentials
        </span>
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

  const renderNavContent = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#08211A] via-[#0C2D23] to-[#081F18] text-[#F5F3EE] select-none">
      {/* Brand Header */}
      <div
        className={`h-[76px] border-b border-white/[0.08] flex items-center ${
          isCollapsed ? 'justify-center px-3' : 'justify-between px-5'
        }`}
      >
        <Link
          href={defaultDashboard}
          onClick={() => setDrawerOpen(false)}
          className={`flex items-center gap-3.5 min-w-0 group ${isCollapsed ? 'justify-center' : ''}`}
          title={settings.websiteName}
        >
          {settings.logoUrl ? (
            <div className="w-10 h-10 rounded-xl bg-white p-1 border border-[#C5A059]/45 shadow-md flex-shrink-0 flex items-center justify-center overflow-hidden">
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#164B3B] to-[#0B2920] border border-[#C5A059]/50 text-[#E5C98B] font-serif font-semibold text-base flex items-center justify-center flex-shrink-0 shadow-md">
              {settings.monogram || 'TV'}
            </div>
          )}

          {!isCollapsed && (
            <div className="min-w-0">
              <div className="font-serif text-[15px] font-semibold tracking-wide text-white leading-tight truncate group-hover:text-[#E5C98B] transition-colors">
                {settings.websiteName}
              </div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-[#C5A059] font-medium truncate mt-0.5">
                {staffProfile.branch ? staffProfile.branch.name : 'Executive PMS'}
              </div>
            </div>
          )}
        </Link>

        {isMobile && (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto py-5 px-3 space-y-6">
        {NAV_GROUPS.map((groupName) => {
          const items = visibleLinks.filter((link) => link.group === groupName);
          if (items.length === 0) return null;

          return (
            <div key={groupName} className="space-y-1.5">
              {!isCollapsed ? (
                <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7DA496]">
                  {groupName}
                </div>
              ) : (
                <div className="mx-3 my-2 h-px bg-white/[0.08]" />
              )}

              {items.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== '/dashboard/corporate' && pathname.startsWith(`${item.href}/`));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    title={isCollapsed ? item.label : undefined}
                    className={`relative flex items-center ${
                      isCollapsed ? 'justify-center px-2.5' : 'gap-3 px-3.5'
                    } py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 group ${
                      active
                        ? 'bg-[#185140] text-white shadow-[0_4px_14px_rgba(0,0,0,0.22)] ring-1 ring-[#2B7760]/60'
                        : 'text-[#C2D6CE] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#C5A059]"
                      />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] flex-shrink-0 transition-colors duration-200 ${
                        active
                          ? 'text-[#E3C47E]'
                          : 'text-[#84AA9C] group-hover:text-[#D5E6DF]'
                      }`}
                    />
                    {!isCollapsed && <span className="truncate tracking-[0.01em]">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer: Collapse Toggle + Staff Identity */}
      <div className="border-t border-white/[0.08] p-3 space-y-2.5 bg-[#071C16]/80">
        {!isMobile && (
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`w-full flex items-center ${
              isCollapsed ? 'justify-center' : 'justify-between px-3'
            } py-2 rounded-xl text-[11px] font-medium text-[#8FB2A4] hover:text-white hover:bg-white/[0.06] transition`}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {!isCollapsed && <span className="tracking-wide">Collapse Navigation</span>}
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}

        <div
          className={`flex items-center ${
            isCollapsed ? 'justify-center flex-col gap-2 py-1' : 'justify-between gap-2.5 px-2.5 py-2'
          } rounded-xl bg-white/[0.04] border border-white/[0.07]`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1B5A48] to-[#0E352A] border border-[#C5A059]/45 text-[#E5C98B] text-xs font-bold flex items-center justify-center flex-shrink-0">
              {initials || 'ST'}
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {staffProfile.fullName}
                </div>
                <div className="text-[10px] text-[#C5A059] font-medium truncate">
                  {ROLE_LABELS[staffProfile.role]}
                </div>
              </div>
            )}
          </div>

          <div className={`flex items-center ${isCollapsed ? 'flex-col gap-1' : 'gap-1'}`}>
            <Link
              href="/"
              target="_blank"
              title="Open Public Hotel Website"
              className="p-1.5 rounded-lg text-[#8FB2A4] hover:text-white hover:bg-white/10 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 rounded-lg text-[#8FB2A4] hover:text-red-300 hover:bg-red-500/15 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#071511] flex">
      {/* Mobile Slide-Out Drawer & Backdrop */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-opacity duration-300 ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          onClick={() => setDrawerOpen(false)}
          className="absolute inset-0 bg-[#04120E]/65 backdrop-blur-sm"
        />
        <aside
          className={`relative z-10 h-full w-[280px] max-w-[85vw] shadow-2xl transform transition-transform duration-300 ease-out ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderNavContent(false, true)}
        </aside>
      </div>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block sticky top-0 h-screen flex-shrink-0 border-r border-[#174234]/70 transition-[width] duration-300 ease-out ${
          collapsed ? 'w-[84px]' : 'w-[272px]'
        }`}
      >
        {renderNavContent(collapsed, false)}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-[76px] bg-white/90 dark:bg-[#0B1D18]/90 backdrop-blur-md border-b border-[#E6E3DA] dark:border-[#19372E] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#19372E] bg-[#FAF9F6] dark:bg-[#0F2720] text-[#0D3127] dark:text-[#E5EFEA] hover:border-[#1B5A48] transition"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-serif text-lg sm:text-[22px] font-semibold text-[#0B251E] dark:text-[#F6F5F0] tracking-tight truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-[11px] sm:text-xs text-[#64736D] dark:text-[#8FB0A4] truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0">
            {headerActions}

            <div className="hidden md:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F2F7F5] dark:bg-[#102E25] border border-[#D4E6DF] dark:border-[#1E4D3E] text-[11px] font-semibold text-[#134738] dark:text-[#A4D4C3]">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="truncate max-w-[200px]">
                {staffProfile.branch
                  ? `${staffProfile.branch.name} · ${staffProfile.branch.state}`
                  : 'Global Executive Clearance'}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              className="p-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#19372E] bg-[#FAF9F6] dark:bg-[#0F2720] text-[#0D3127] dark:text-[#E5C98B] hover:border-[#1B5A48] dark:hover:border-[#C5A059] transition"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-7">
          {children}
        </main>
      </div>
    </div>
  );
}
