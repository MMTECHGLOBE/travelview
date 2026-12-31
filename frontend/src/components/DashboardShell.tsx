'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  CheckCheck,
  ChefHat,
  ClipboardList,
  DoorOpen,
  ExternalLink,
  Fuel,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Sparkles,
  Sun,
  UserCircle,
  UtensilsCrossed,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { STAFF_ROLES, StaffRole } from '@travelview/shared';
import { useAuth } from '@/context/AuthContext';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import { useTheme } from '@/context/ThemeContext';
import { getStaffIdentity, getTimeGreeting } from '@/lib/staff-identity';
import {
  fetchOpsNotifications,
  markAllOpsNotificationsRead,
  markOpsNotificationRead,
  OpsNotificationsResponse,
} from '@/lib/ops-api';

interface NavLink {
  label: string;
  description: string;
  href: string;
  group: 'Head Office' | 'Hotel Operations' | 'Account';
  roles: StaffRole[];
  icon: React.ComponentType<{ className?: string }>;
}

const DASHBOARD_LINKS: NavLink[] = [
  {
    label: 'Corporate HQ',
    description: 'Branches & Staff',
    href: '/dashboard/corporate',
    group: 'Head Office',
    roles: ['super_admin', 'corporate_viewer'],
    icon: LayoutDashboard,
  },
  {
    label: 'Website & Brand CMS',
    description: 'Edit Website & Photos',
    href: '/dashboard/branding',
    group: 'Head Office',
    roles: ['super_admin'],
    icon: Palette,
  },
  {
    label: 'Branch Operations',
    description: 'Rooms, Prices & Photos',
    href: '/dashboard/branch',
    group: 'Hotel Operations',
    roles: ['super_admin', 'branch_manager'],
    icon: Building2,
  },
  {
    label: 'Front Desk',
    description: 'Check-In & Rooms',
    href: '/dashboard/front-desk',
    group: 'Hotel Operations',
    roles: ['super_admin', 'branch_manager', 'front_desk'],
    icon: DoorOpen,
  },
  {
    label: 'Housekeeping',
    description: 'Room Cleaning',
    href: '/dashboard/housekeeping',
    group: 'Hotel Operations',
    roles: ['super_admin', 'branch_manager', 'housekeeping'],
    icon: Sparkles,
  },
  {
    label: 'Accounts & Finance',
    description: 'Payments & Reports',
    href: '/dashboard/accounts',
    group: 'Hotel Operations',
    roles: ['super_admin', 'corporate_viewer', 'branch_manager', 'accounts'],
    icon: Receipt,
  },
  {
    label: 'Waiter / Food Orders',
    description: 'Take & Send Food Orders',
    href: '/dashboard/waiter',
    group: 'Hotel Operations',
    roles: [
      'super_admin',
      'corporate_viewer',
      'branch_manager',
      'waiter',
      'food_and_beverage',
      'kitchen_manager',
      'front_desk',
    ],
    icon: UtensilsCrossed,
  },
  {
    label: 'Kitchen & Ops',
    description: 'Orders & Food Preparation',
    href: '/dashboard/kitchen',
    group: 'Hotel Operations',
    roles: [
      'super_admin',
      'corporate_viewer',
      'branch_manager',
      'kitchen',
      'kitchen_manager',
      'waiter',
      'food_and_beverage',
      'front_desk',
    ],
    icon: ChefHat,
  },
  {
    label: 'Store & Inventory',
    description: 'Stock, Recipes & Suppliers',
    href: '/dashboard/store',
    group: 'Hotel Operations',
    roles: [
      'super_admin',
      'corporate_viewer',
      'branch_manager',
      'store_manager',
      'procurement',
      'maintenance_supervisor',
      'accounts',
    ],
    icon: Package,
  },
  {
    label: 'Maintenance',
    description: 'Room & Facility Repairs',
    href: '/dashboard/maintenance',
    group: 'Hotel Operations',
    roles: [
      'super_admin',
      'corporate_viewer',
      'branch_manager',
      'maintenance_supervisor',
      'maintenance_technician',
      'maintenance',
      'accounts',
    ],
    icon: Wrench,
  },
  {
    label: 'Diesel Management',
    description: 'Tanks, Purchases & Generators',
    href: '/dashboard/diesel',
    group: 'Hotel Operations',
    roles: [
      'super_admin',
      'corporate_viewer',
      'branch_manager',
      'utilities_manager',
      'maintenance_supervisor',
      'accounts',
    ],
    icon: Fuel,
  },
  {
    label: 'Electricity',
    description: 'Meters, Readings & Bills',
    href: '/dashboard/electricity',
    group: 'Hotel Operations',
    roles: [
      'super_admin',
      'corporate_viewer',
      'branch_manager',
      'utilities_manager',
      'maintenance_supervisor',
      'accounts',
    ],
    icon: Zap,
  },
  {
    label: 'Ops Reports & Audit',
    description: 'Expenses & Activity Log',
    href: '/dashboard/reports',
    group: 'Head Office',
    roles: [
      'super_admin',
      'corporate_viewer',
      'branch_manager',
      'accounts',
      'kitchen_manager',
      'store_manager',
      'maintenance_supervisor',
      'utilities_manager',
    ],
    icon: ClipboardList,
  },
  {
    label: 'My Profile',
    description: 'Photo & Details',
    href: '/dashboard/profile',
    group: 'Account',
    roles: [...STAFF_ROLES],
    icon: UserCircle,
  },
];

const NAV_GROUPS: Array<NavLink['group']> = ['Head Office', 'Hotel Operations', 'Account'];

interface DashboardShellProps {
  title: string;
  subtitle?: string;
  allowedRoles: StaffRole[];
  hideWelcomeBanner?: boolean;
  children: React.ReactNode;
}

export function DashboardShell({
  title,
  subtitle,
  allowedRoles,
  hideWelcomeBanner = false,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, staffProfile, defaultDashboard, loading, signOut } = useAuth();
  const { settings } = useSiteSettings();
  const { theme, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<OpsNotificationsResponse | null>(null);

  useEffect(() => {
    if (!staffProfile) return;
    let active = true;
    const load = () => {
      fetchOpsNotifications()
        .then((res) => {
          if (active) setNotifs(res);
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [staffProfile]);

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
      <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#07131E] flex flex-col items-center justify-center gap-4 text-ink-primary">
        <div className="w-12 h-12 rounded-2xl bg-[#0D3127] border border-[#C5A059]/45 flex items-center justify-center shadow-luxury">
          <Loader2 className="w-5 h-5 animate-spin text-[#C5A059]" />
        </div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-ink-muted">
          Loading your dashboard...
        </span>
      </div>
    );
  }

  const visibleLinks = DASHBOARD_LINKS.filter((item) => item.roles.includes(staffProfile.role));
  const identity = getStaffIdentity(staffProfile);
  const initials = identity.displayName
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
    <div className="flex flex-col h-full bg-gradient-to-b from-[#08211A] via-[#0D3127] to-[#081F18] text-[#F5F3EE] select-none">
      {/* Hotel Brand Header */}
      <div
        className={`h-[78px] border-b border-white/[0.08] flex items-center ${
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
            <div className="w-11 h-11 rounded-xl bg-white p-1 border border-[#C5A059]/45 shadow-md flex-shrink-0 flex items-center justify-center overflow-hidden">
              <img
                src={settings.logoUrl}
                alt={settings.websiteName}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#185140] to-[#0B2920] border border-[#C5A059]/50 text-[#E5C98B] font-serif font-semibold text-base flex items-center justify-center flex-shrink-0 shadow-md">
              {settings.monogram || 'TV'}
            </div>
          )}

          {!isCollapsed && (
            <div className="min-w-0">
              <div className="font-serif text-[15px] font-semibold tracking-wide text-white leading-tight truncate group-hover:text-[#E5C98B] transition-colors">
                {settings.websiteName}
              </div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-[#C5A059] font-medium truncate mt-0.5">
                {staffProfile.branch ? staffProfile.branch.name : 'Corporate HQ (Abuja)'}
              </div>
            </div>
          )}
        </Link>

        {isMobile && (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition"
            aria-label="Close Menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain py-5 px-3 space-y-6">
        {NAV_GROUPS.map((group) => {
          const items = visibleLinks.filter((l) => l.group === group);
          if (items.length === 0) return null;

          return (
            <div key={group} className="space-y-1.5">
              {!isCollapsed ? (
                <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7DA496]">
                  {group}
                </div>
              ) : (
                <div className="mx-3 my-2 h-px bg-white/[0.08]" />
              )}

              {items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    title={isCollapsed ? `${item.label} — ${item.description}` : undefined}
                    className={`relative flex items-center ${
                      isCollapsed ? 'justify-center px-2.5 py-3' : 'gap-3.5 px-3.5 py-2.5'
                    } rounded-xl transition-all duration-200 group ${
                      active
                        ? 'bg-[#185140] text-white shadow-[0_4px_14px_rgba(0,0,0,0.24)] ring-1 ring-[#2B7760]/60'
                        : 'text-[#C2D6CE] hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#C5A059]"
                      />
                    )}
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
                        active
                          ? 'bg-white/10 text-[#E5C98B]'
                          : 'bg-white/[0.04] text-[#84AA9C] group-hover:bg-white/[0.08] group-hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    {!isCollapsed && (
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold leading-tight truncate">
                          {item.label}
                        </div>
                        <div
                          className={`text-[10px] truncate mt-0.5 ${
                            active ? 'text-[#C9DFD6]' : 'text-[#7DA496] group-hover:text-[#A9C6BA]'
                          }`}
                        >
                          {item.description}
                        </div>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer: Collapse Toggle & Staff Card */}
      <div className="border-t border-white/[0.08] p-3 space-y-2.5 bg-[#071C16]/85">
        {!isMobile && (
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`w-full flex items-center ${
              isCollapsed ? 'justify-center' : 'justify-between px-3'
            } py-2 rounded-xl text-[11px] font-medium text-[#8FB2A4] hover:text-white hover:bg-white/[0.06] transition`}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {!isCollapsed && <span className="tracking-wide">Collapse Sidebar</span>}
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
          } rounded-xl bg-white/[0.04] border border-white/[0.08]`}
        >
          <Link
            href="/dashboard/profile"
            onClick={() => setDrawerOpen(false)}
            title="View & Edit My Profile"
            className="flex items-center gap-2.5 min-w-0 group"
          >
            {staffProfile.avatarUrl ? (
              <img
                src={staffProfile.avatarUrl}
                alt={staffProfile.fullName}
                className="w-9 h-9 rounded-full object-cover border border-[#C5A059]/60 flex-shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1B5A48] to-[#0E352A] border border-[#C5A059]/45 text-[#E5C98B] text-xs font-bold flex items-center justify-center flex-shrink-0">
                {initials || 'TV'}
              </div>
            )}
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate group-hover:text-[#E5C98B] transition-colors">
                  {identity.displayName}
                </div>
                <div className="text-[10px] text-[#C5A059] font-medium truncate">
                  {identity.titleLabel}
                </div>
              </div>
            )}
          </Link>

          <div className={`flex items-center ${isCollapsed ? 'flex-col gap-1' : 'gap-1'}`}>
            <Link
              href="/"
              target="_blank"
              title="Preview Live Website"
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
    <div className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#F7F6F2] dark:bg-[#07131E] flex">
      {/* Mobile Slide-Out Drawer (Independently Scrollable & Locked) */}
      <div
        className={`fixed inset-0 z-50 h-[100dvh] lg:hidden transition-opacity duration-300 ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          onClick={() => setDrawerOpen(false)}
          className="absolute inset-0 bg-[#04120E]/65 backdrop-blur-sm touch-none"
        />
        <aside
          className={`relative z-10 h-full w-[284px] max-w-[85vw] bg-[#0B2820] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl overscroll-contain transform transition-transform duration-300 ease-out ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderSidebarInner(false, true)}
        </aside>
      </div>

      {/* Desktop Collapsible Sidebar (Locked Fixed Left Nav) */}
      <aside
        className={`hidden lg:block h-full flex-shrink-0 border-r border-[#174234]/70 transition-[width] duration-300 ease-out ${
          collapsed ? 'w-[84px]' : 'w-[280px]'
        }`}
      >
        {renderSidebarInner(collapsed, false)}
      </aside>

      {/* Main Column: Locked Top Header + Independently Scrollable Content */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="flex-shrink-0 z-30 min-h-[72px] sm:min-h-[78px] pt-[env(safe-area-inset-top)] bg-white/95 dark:bg-[#0B1B29]/95 backdrop-blur-md border-b border-[#E6E3DA] dark:border-[#1E354B] px-4 sm:px-8 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#1E354B] bg-[#FAF9F6] dark:bg-[#0E2133] text-[#0D3127] dark:text-[#FAF8F5] hover:border-[#1B5A48] transition"
              aria-label="Open Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-serif text-lg sm:text-[22px] font-semibold text-[#0B251E] dark:text-[#FAF8F5] tracking-tight truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-[11px] sm:text-xs text-[#64736D] dark:text-[#9EB0C2] truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            {/* Operational Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                title="Notifications"
                aria-label="Notifications"
                className="relative p-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#1E354B] bg-[#FAF9F6] dark:bg-[#0E2133] text-[#0D3127] dark:text-[#E5C98B] hover:border-[#1B5A48] transition"
              >
                <Bell className="w-4 h-4" />
                {(notifs?.unreadCount ?? 0) > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {notifs!.unreadCount > 9 ? '9+' : notifs!.unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] w-80 sm:w-96 max-h-[420px] overflow-y-auto rounded-2xl bg-surface-card border border-surface-border shadow-2xl z-50">
                  <div className="px-4 py-3 border-b border-surface-border flex items-center justify-between">
                    <span className="text-xs font-bold text-ink-primary">
                      Notifications ({notifs?.unreadCount ?? 0} unread)
                    </span>
                    {(notifs?.unreadCount ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await markAllOpsNotificationsRead();
                          const updated = await fetchOpsNotifications();
                          setNotifs(updated);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#134738] dark:text-[#8DD3BC] hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                      </button>
                    )}
                  </div>
                  {(notifs?.notifications ?? []).length === 0 ? (
                    <div className="p-6 text-center text-xs text-ink-muted">
                      No notifications right now.
                    </div>
                  ) : (
                    <div className="divide-y divide-surface-border">
                      {notifs!.notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.isRead) {
                              await markOpsNotificationRead(n.id);
                              setNotifs((prev) =>
                                prev
                                  ? {
                                      unreadCount: Math.max(0, prev.unreadCount - 1),
                                      notifications: prev.notifications.map((item) =>
                                        item.id === n.id ? { ...item, isRead: true } : item
                                      ),
                                    }
                                  : prev
                              );
                            }
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-surface-canvas/70 transition space-y-1 ${
                            n.isRead ? 'opacity-70' : 'bg-[#FBF9F4] dark:bg-[#0D2131]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#B8924A]">
                              {n.module}
                              {n.branch ? ` · ${n.branch.name}` : ''}
                            </span>
                            <span className="text-[10px] text-ink-muted">
                              {new Date(n.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-ink-primary">{n.title}</div>
                          <div className="text-[11px] text-ink-muted leading-relaxed">
                            {n.message}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Link
              href="/dashboard/profile"
              title="My Profile"
              className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-[#E6E3DA] dark:border-[#1E354B] bg-[#FAF9F6] dark:bg-[#0E2133] hover:border-[#1B5A48] transition"
            >
              {staffProfile.avatarUrl ? (
                <img
                  src={staffProfile.avatarUrl}
                  alt={staffProfile.fullName}
                  className="w-7 h-7 rounded-full object-cover border border-[#C5A059]/50"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-[#0D3127] text-[#E5C98B] text-[10px] font-bold flex items-center justify-center">
                  {initials || 'TV'}
                </span>
              )}
              <div className="hidden md:flex flex-col leading-tight max-w-[160px]">
                <span className="text-xs font-semibold text-ink-primary truncate">
                  {identity.shortName}
                </span>
                <span className="text-[10px] font-medium text-[#B8924A] truncate">
                  {identity.titleLabel}
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              className="p-2.5 rounded-xl border border-[#E6E3DA] dark:border-[#1E354B] bg-[#FAF9F6] dark:bg-[#0E2133] text-[#0D3127] dark:text-[#E5C98B] hover:border-[#1B5A48] transition"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <div
          className={`flex-1 min-h-0 overscroll-y-contain pb-[env(safe-area-inset-bottom)] ${
            drawerOpen ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          <main className="p-4 sm:p-8 max-w-[1400px] w-full mx-auto space-y-7">
          {!hideWelcomeBanner && (
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#08211A] via-[#0D3127] to-[#144537] text-white p-6 sm:p-7 shadow-luxury border border-[#1E5947]/60">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#C5A059]/12 blur-3xl"
              />
              <div className="relative space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#C5A059]/40 text-[11px] font-semibold tracking-wider text-[#E5C98B]">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    {identity.badgeLabel}
                  </span>
                  {staffProfile.branch?.name && (
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-medium text-[#DCEAE4]">
                      {staffProfile.branch.name}
                    </span>
                  )}
                </div>

                <h2 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-white">
                  {getTimeGreeting()}, {identity.displayName}
                </h2>
                <p className="text-xs sm:text-sm text-[#B8D2C8]">
                  {identity.titleLabel}
                  {staffProfile.branch?.name ? ` · ${staffProfile.branch.name}` : ''} ·{' '}
                  {settings.websiteName}
                </p>
              </div>
            </section>
          )}
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
