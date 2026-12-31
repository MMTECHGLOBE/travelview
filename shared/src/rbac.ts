import {
  BRANCH_ROLES,
  CORPORATE_ROLES,
  DepartmentKey,
  Permission,
  StaffRole,
} from './types';

// =============================================================================
// RBAC PERMISSION MATRIX & ROLE ROUTING HELPERS
// =============================================================================

export const ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  super_admin: [
    'corporate:read',
    'corporate:branches:write',
    'corporate:staff:invite',
    'corporate:impersonate',
    'branch:read',
    'branch:categories:write',
    'branch:rooms:write',
    'branch:rooms:maintenance',
    'branch:staff:invite',
    'branch:staff:status',
    'frontdesk:bookings:read',
    'frontdesk:checkin',
    'frontdesk:checkout',
    'frontdesk:walkin',
    'housekeeping:read',
    'housekeeping:clean',
    'accounts:read',
    'accounts:export',
    'kitchen:read',
    'kitchen:orders:create',
    'kitchen:orders:process',
    'kitchen:orders:serve',
    'kitchen:recipes:write',
    'kitchen:wastage:write',
    'store:read',
    'store:write',
    'store:adjust:approve',
    'maintenance:read',
    'maintenance:create',
    'maintenance:assign',
    'maintenance:work',
    'maintenance:verify',
    'diesel:read',
    'diesel:write',
    'electricity:read',
    'electricity:write',
    'reports:ops:read',
    'audit:read',
    'procurement:read',
    'fnb:read',
  ],
  corporate_viewer: [
    'corporate:read',
    'branch:read',
    'accounts:read',
    'accounts:export',
    'kitchen:read',
    'store:read',
    'maintenance:read',
    'diesel:read',
    'electricity:read',
    'reports:ops:read',
    'audit:read',
  ],
  branch_manager: [
    'branch:read',
    'branch:categories:write',
    'branch:rooms:write',
    'branch:rooms:maintenance',
    'branch:staff:invite',
    'branch:staff:status',
    'frontdesk:bookings:read',
    'frontdesk:checkin',
    'frontdesk:checkout',
    'frontdesk:walkin',
    'housekeeping:read',
    'housekeeping:clean',
    'accounts:read',
    'accounts:export',
    'kitchen:read',
    'kitchen:orders:create',
    'kitchen:orders:process',
    'kitchen:orders:serve',
    'kitchen:recipes:write',
    'kitchen:wastage:write',
    'store:read',
    'store:write',
    'store:adjust:approve',
    'maintenance:read',
    'maintenance:create',
    'maintenance:assign',
    'maintenance:verify',
    'diesel:read',
    'diesel:write',
    'electricity:read',
    'electricity:write',
    'reports:ops:read',
    'audit:read',
    'procurement:read',
    'fnb:read',
  ],
  front_desk: [
    'branch:read',
    'frontdesk:bookings:read',
    'frontdesk:checkin',
    'frontdesk:checkout',
    'frontdesk:walkin',
    'kitchen:read',
    'kitchen:orders:create',
    'maintenance:create',
  ],
  housekeeping: [
    'branch:read',
    'housekeeping:read',
    'housekeeping:clean',
    'maintenance:create',
  ],
  accounts: [
    'branch:read',
    'accounts:read',
    'accounts:export',
    'store:read',
    'maintenance:read',
    'diesel:read',
    'electricity:read',
    'reports:ops:read',
  ],
  kitchen: [
    'branch:read',
    'kitchen:read',
    'kitchen:orders:process',
    'kitchen:wastage:write',
  ],
  kitchen_manager: [
    'branch:read',
    'kitchen:read',
    'kitchen:orders:create',
    'kitchen:orders:process',
    'kitchen:orders:serve',
    'kitchen:wastage:write',
    'reports:ops:read',
  ],
  waiter: [
    'branch:read',
    'kitchen:read',
    'kitchen:orders:create',
    'kitchen:orders:serve',
    'fnb:read',
  ],
  procurement: [
    'branch:read',
    'procurement:read',
    'store:read',
    'store:write',
  ],
  store_manager: [
    'branch:read',
    'procurement:read',
    'store:read',
    'store:write',
    'kitchen:recipes:write',
    'reports:ops:read',
    'audit:read',
  ],
  food_and_beverage: [
    'branch:read',
    'kitchen:read',
    'kitchen:orders:create',
    'kitchen:orders:serve',
    'fnb:read',
  ],
  maintenance_supervisor: [
    'branch:read',
    'branch:rooms:maintenance',
    'maintenance:read',
    'maintenance:create',
    'maintenance:assign',
    'maintenance:work',
    'maintenance:verify',
    'store:read',
    'reports:ops:read',
  ],
  maintenance_technician: [
    'branch:read',
    'maintenance:read',
    'maintenance:work',
    'store:read',
  ],
  maintenance: [
    'branch:read',
    'maintenance:read',
    'maintenance:work',
    'store:read',
  ],
  utilities_manager: [
    'branch:read',
    'diesel:read',
    'diesel:write',
    'electricity:read',
    'electricity:write',
    'reports:ops:read',
  ],
};

/**
 * Maps each branch staff role to its required branch department key.
 * Branch managers can only invite a role if that department is configured/active on their branch.
 */
export const ROLE_TO_DEPARTMENT_KEY: Partial<Record<StaffRole, DepartmentKey>> = {
  branch_manager: 'admin',
  front_desk: 'front_desk',
  housekeeping: 'housekeeping',
  accounts: 'accounts',
  kitchen: 'kitchen',
  kitchen_manager: 'kitchen',
  waiter: 'food_and_beverage',
  procurement: 'procurement',
  store_manager: 'procurement',
  food_and_beverage: 'food_and_beverage',
  maintenance_supervisor: 'maintenance',
  maintenance_technician: 'maintenance',
  maintenance: 'maintenance',
  utilities_manager: 'maintenance',
};

export const ROLE_LABELS: Record<StaffRole, string> = {
  super_admin: 'Super Admin (Corporate HQ)',
  corporate_viewer: 'Corporate Viewer (Read-Only)',
  branch_manager: 'Branch Manager',
  front_desk: 'Front Desk / Reception',
  housekeeping: 'Housekeeping & Laundry',
  accounts: 'Accounts & Finance',
  kitchen: 'Kitchen Staff',
  kitchen_manager: 'Kitchen Manager',
  waiter: 'Waiter / Service Staff',
  procurement: 'Procurement & Store',
  store_manager: 'Store Manager',
  food_and_beverage: 'Food & Beverages',
  maintenance_supervisor: 'Maintenance Supervisor',
  maintenance_technician: 'Maintenance Technician',
  maintenance: 'Maintenance Technician',
  utilities_manager: 'Utilities Manager',
};

export function isCorporateRole(role: StaffRole): boolean {
  return CORPORATE_ROLES.includes(role);
}

export function isBranchRole(role: StaffRole): boolean {
  return BRANCH_ROLES.includes(role);
}

export function getPermissionsForRole(role: StaffRole): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export function hasPermission(role: StaffRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Enforces invite hierarchy:
 * - super_admin can invite super_admin, corporate_viewer, or branch_manager (and any branch role if needed)
 * - branch_manager can invite non-corporate operational staff strictly within their branch
 */
export function canInviteRole(inviterRole: StaffRole, targetRole: StaffRole): boolean {
  if (inviterRole === 'super_admin') {
    return true;
  }

  if (inviterRole === 'branch_manager') {
    const allowedTargets: StaffRole[] = [
      'front_desk',
      'housekeeping',
      'accounts',
      'kitchen',
      'kitchen_manager',
      'waiter',
      'procurement',
      'store_manager',
      'food_and_beverage',
      'maintenance_supervisor',
      'maintenance_technician',
      'maintenance',
      'utilities_manager',
    ];
    return allowedTargets.includes(targetRole);
  }

  return false;
}

/**
 * Unified Login auto-redirect path resolver based on StaffRole (or null for customer).
 */
export function getDashboardRouteForRole(role: StaffRole | null | undefined): string {
  switch (role) {
    case 'super_admin':
    case 'corporate_viewer':
      return '/dashboard/corporate';
    case 'branch_manager':
      return '/dashboard/branch';
    case 'front_desk':
      return '/dashboard/front-desk';
    case 'housekeeping':
      return '/dashboard/housekeeping';
    case 'accounts':
      return '/dashboard/accounts';
    case 'kitchen':
    case 'kitchen_manager':
      return '/dashboard/kitchen';
    case 'waiter':
    case 'food_and_beverage':
      return '/dashboard/waiter';
    case 'procurement':
    case 'store_manager':
      return '/dashboard/store';
    case 'maintenance_supervisor':
    case 'maintenance_technician':
    case 'maintenance':
      return '/dashboard/maintenance';
    case 'utilities_manager':
      return '/dashboard/diesel';
    default:
      return '/';
  }
}
