import { ROLE_LABELS, StaffProfile } from '@travelview/shared';

export type StaffTier = 'corporate' | 'branch_manager' | 'department_staff';

export interface StaffIdentityDisplay {
  tier: StaffTier;
  displayName: string;
  shortName: string;
  badgeLabel: string;
  titleLabel: string;
  locationLabel: string;
}

export function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getStaffIdentity(staff: StaffProfile | null | undefined): StaffIdentityDisplay {
  if (!staff) {
    return {
      tier: 'corporate',
      displayName: 'Corporate Staff',
      shortName: 'Staff',
      badgeLabel: 'CORPORATE STAFF',
      titleLabel: 'Corporate Staff',
      locationLabel: 'Corporate HQ',
    };
  }

  const cleanedName = staff.fullName
    .replace(/\bsuper\s*admin\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (staff.role === 'super_admin' || staff.role === 'corporate_viewer') {
    const displayName = cleanedName || 'Corporate Staff';
    return {
      tier: 'corporate',
      displayName,
      shortName: displayName.split(' ')[0] || displayName,
      badgeLabel: 'CORPORATE STAFF',
      titleLabel: 'Corporate Staff',
      locationLabel: 'Corporate HQ',
    };
  }

  if (staff.role === 'branch_manager') {
    const displayName = cleanedName || 'Branch Manager';
    return {
      tier: 'branch_manager',
      displayName,
      shortName: displayName.split(' ')[0] || displayName,
      badgeLabel: 'BRANCH MANAGER',
      titleLabel: 'Branch Manager',
      locationLabel: staff.branch?.name || 'Branch Operations',
    };
  }

  const rawDepartment =
    staff.department?.name?.trim() || ROLE_LABELS[staff.role] || 'Operations';
  const departmentLabel = /department$/i.test(rawDepartment)
    ? rawDepartment
    : `${rawDepartment} Department`;
  const displayName = cleanedName || 'Staff Member';

  return {
    tier: 'department_staff',
    displayName,
    shortName: displayName.split(' ')[0] || displayName,
    badgeLabel: departmentLabel.toUpperCase(),
    titleLabel: departmentLabel,
    locationLabel: staff.branch?.name || 'Hotel Property',
  };
}
