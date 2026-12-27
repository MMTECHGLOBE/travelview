import { apiRequest } from './api';

// =============================================================================
// OPERATIONAL MODULES API CLIENT (STORE, KITCHEN, MAINTENANCE, DIESEL, ELECTRICITY, HUB)
// =============================================================================

function buildQuery(params?: Record<string, string | undefined | null>): string {
  if (!params) return '';
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v && v !== 'ALL') qs.set(k, v);
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

// -----------------------------------------------------------------------------
// 1. STORE & INVENTORY
// -----------------------------------------------------------------------------

export interface StoreOverviewResponse {
  summary: {
    totalItems: number;
    lowStockCount: number;
    totalValuation: number;
    totalSuppliers: number;
    pendingAdjustmentsCount: number;
    recipesConfiguredCount: number;
    autoDeductionsCount: number;
  };
  categories: Array<{ id: string; branchId: string; name: string; branch: { id: string; name: string } }>;
  suppliers: Array<{
    id: string;
    branchId: string;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
    branch: { id: string; name: string };
  }>;
  items: Array<{
    id: string;
    branchId: string;
    categoryId: string;
    name: string;
    sku: string | null;
    unit: string;
    currentStock: number;
    minStockLevel: number;
    unitCost: number;
    totalValue: number;
    isLowStock: boolean;
    category: { id: string; name: string };
    branch: { id: string; name: string };
  }>;
  transactions: Array<{
    id: string;
    branchId: string;
    itemId: string;
    transactionType: string;
    quantityChange: number;
    unit: string;
    previousBalance: number;
    newBalance: number;
    unitCost: number;
    totalCost: number;
    departmentName: string | null;
    reason: string;
    createdAt: string;
    item: { id: string; name: string; unit: string };
    branch: { id: string; name: string };
    supplier: { id: string; name: string } | null;
    performedBy: { id: string; fullName: string; role: string };
    approvedBy: { id: string; fullName: string } | null;
    kitchenOrder: {
      id: string;
      orderNumber: string;
      roomOrTable?: string;
      status?: string;
      items?: Array<{ id: string; itemName: string; quantity: number }>;
    } | null;
    maintenanceRequest: { id: string; requestNumber: string } | null;
  }>;
  menuItems: Array<{
    id: string;
    branchId: string;
    name: string;
    category: string;
    price: number;
    description: string | null;
    branch: { id: string; name: string };
    recipeIngredients: Array<{
      id: string;
      inventoryItemId: string;
      quantity: number;
      unit: string;
      inventoryItem: { id: string; name: string; unit: string; currentStock: number; unitCost: number };
    }>;
  }>;
  autoDeductions: Array<{
    id: string;
    branchId: string;
    itemId: string;
    transactionType: string;
    quantityChange: number;
    unit: string;
    previousBalance: number;
    newBalance: number;
    unitCost: number;
    totalCost: number;
    reason: string;
    createdAt: string;
    item: { id: string; name: string; unit: string };
    branch: { id: string; name: string };
    performedBy: { id: string; fullName: string; role: string };
    kitchenOrder: {
      id: string;
      orderNumber: string;
      roomOrTable: string;
      status: string;
      items: Array<{ id: string; itemName: string; quantity: number }>;
    } | null;
  }>;
  adjustments: Array<{
    id: string;
    branchId: string;
    requestedQuantityChange: number;
    unit: string;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    reviewNote: string | null;
    createdAt: string;
    item: { id: string; name: string; unit: string; currentStock: number };
    branch: { id: string; name: string };
    requestedBy: { id: string; fullName: string };
    reviewedBy: { id: string; fullName: string } | null;
  }>;
  auditLogs: Array<{
    id: string;
    module: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    performedByName: string;
    performedByRole: string;
    createdAt: string;
    branch: { id: string; name: string } | null;
  }>;
}

export const fetchStoreOverview = (branchId?: string) =>
  apiRequest<StoreOverviewResponse>(`/api/ops/store/overview${buildQuery({ branchId })}`, {
    requireAuth: true,
  });

export const createStoreCategory = (body: { branchId?: string; name: string }) =>
  apiRequest('/api/ops/store/categories', { method: 'POST', body, requireAuth: true });

export const createStoreSupplier = (body: {
  branchId?: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}) => apiRequest('/api/ops/store/suppliers', { method: 'POST', body, requireAuth: true });

export const createStoreItem = (body: {
  branchId?: string;
  categoryId: string;
  name: string;
  sku?: string;
  unit: string;
  minStockLevel: number;
  unitCost: number;
  openingStock: number;
  supplierId?: string | null;
}) => apiRequest('/api/ops/store/items', { method: 'POST', body, requireAuth: true });

export const updateStoreItem = (
  id: string,
  body: {
    name?: string;
    categoryId?: string;
    unit?: string;
    minStockLevel?: number;
    unitCost?: number;
  }
) =>
  apiRequest(`/api/ops/store/items/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
    requireAuth: true,
  });

export const recordStoreStockIn = (body: {
  branchId?: string;
  itemId: string;
  quantity: number;
  unit?: string;
  unitCost?: number;
  supplierId?: string | null;
  receivedDate?: string;
  reason?: string;
}) => apiRequest('/api/ops/store/stock-in', { method: 'POST', body, requireAuth: true });

export const recordStoreIssue = (body: {
  branchId?: string;
  itemId: string;
  transactionType:
    | 'DEPARTMENT_ISSUE'
    | 'MAINTENANCE_ISSUE'
    | 'DAMAGED'
    | 'EXPIRED'
    | 'WASTAGE'
    | 'RECONCILIATION';
  quantity: number;
  unit?: string;
  departmentName?: string;
  reason: string;
  reconciliationDirection?: 'ADD' | 'DEDUCT';
}) => apiRequest('/api/ops/store/issue', { method: 'POST', body, requireAuth: true });

export const requestStockAdjustment = (body: {
  branchId?: string;
  itemId: string;
  requestedQuantityChange: number;
  unit?: string;
  reason: string;
}) => apiRequest('/api/ops/store/adjustments/request', { method: 'POST', body, requireAuth: true });

export const reviewStockAdjustment = (
  id: string,
  body: { decision: 'APPROVED' | 'REJECTED'; reviewNote?: string }
) =>
  apiRequest(`/api/ops/store/adjustments/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    body,
    requireAuth: true,
  });

// -----------------------------------------------------------------------------
// 2. KITCHEN MANAGEMENT
// -----------------------------------------------------------------------------

export interface KitchenOverviewResponse {
  summary: {
    pendingCount: number;
    activeCount: number;
    servedCount: number;
    servedRevenue: number;
    menuItemCount: number;
    wastageCost: number;
  };
  orders: Array<{
    id: string;
    orderNumber: string;
    branchId: string;
    roomOrTable: string;
    guestName: string | null;
    notes: string | null;
    status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
    totalAmount: number;
    stockDeducted: boolean;
    stockReversed: boolean;
    preparationStartedAt: string | null;
    rejectionReason: string | null;
    cancellationReason: string | null;
    createdAt: string;
    branch: { id: string; name: string };
    createdBy: { id: string; fullName: string; role: string };
    acceptedBy: { id: string; fullName: string } | null;
    servedBy: { id: string; fullName: string } | null;
    items: Array<{
      id: string;
      menuItemId: string | null;
      itemName: string;
      quantity: number;
      unitPrice: number;
      subtotal: number;
    }>;
  }>;
  menuItems: Array<{
    id: string;
    branchId: string;
    name: string;
    category: string;
    price: number;
    description: string | null;
    branch: { id: string; name: string };
    recipeIngredients: Array<{
      id: string;
      inventoryItemId: string;
      quantity: number;
      unit: string;
      inventoryItem: { id: string; name: string; unit: string; currentStock: number; unitCost: number };
    }>;
  }>;
  storeItems: Array<{
    id: string;
    branchId: string;
    name: string;
    unit: string;
    currentStock: number;
    unitCost: number;
  }>;
  wastageLogs: Array<{
    id: string;
    itemName: string;
    quantity: number;
    unit: string;
    estimatedCost: number;
    reason: string;
    deductFromStore: boolean;
    createdAt: string;
    branch: { id: string; name: string };
    recordedBy: { id: string; fullName: string };
  }>;
  consumptionHistory: Array<{
    id: string;
    transactionType: string;
    quantityChange: number;
    unit: string;
    previousBalance: number;
    newBalance: number;
    totalCost: number;
    reason: string;
    createdAt: string;
    item: { id: string; name: string; unit: string };
    branch: { id: string; name: string };
    kitchenOrder: { id: string; orderNumber: string; roomOrTable: string } | null;
    performedBy: { id: string; fullName: string };
  }>;
}

export const fetchKitchenOverview = (branchId?: string) =>
  apiRequest<KitchenOverviewResponse>(`/api/ops/kitchen/overview${buildQuery({ branchId })}`, {
    requireAuth: true,
  });

export const createKitchenMenuItem = (body: {
  branchId?: string;
  name: string;
  category: string;
  price: number;
  description?: string;
}) => apiRequest('/api/ops/kitchen/menu-items', { method: 'POST', body, requireAuth: true });

export const updateMenuItemRecipe = (
  menuItemId: string,
  body: { ingredients: Array<{ inventoryItemId: string; quantity: number; unit: string }> }
) =>
  apiRequest(`/api/ops/kitchen/menu-items/${encodeURIComponent(menuItemId)}/recipe`, {
    method: 'PUT',
    body,
    requireAuth: true,
  });

export const createKitchenOrder = (body: {
  branchId?: string;
  roomOrTable: string;
  guestName?: string;
  notes?: string;
  items: Array<{ menuItemId?: string | null; itemName?: string; quantity: number; unitPrice?: number }>;
}) => apiRequest('/api/ops/kitchen/orders', { method: 'POST', body, requireAuth: true });

export const acceptKitchenOrder = (orderId: string) =>
  apiRequest<{ order: unknown; deductions: Array<{ name: string; deducted: number; unit: string }> }>(
    `/api/ops/kitchen/orders/${encodeURIComponent(orderId)}/accept`,
    { method: 'POST', requireAuth: true }
  );

export const rejectKitchenOrder = (orderId: string, reason: string) =>
  apiRequest(`/api/ops/kitchen/orders/${encodeURIComponent(orderId)}/reject`, {
    method: 'POST',
    body: { reason },
    requireAuth: true,
  });

export const updateKitchenOrderStatus = (orderId: string, status: 'PREPARING' | 'READY' | 'SERVED') =>
  apiRequest(`/api/ops/kitchen/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'POST',
    body: { status },
    requireAuth: true,
  });

export const cancelKitchenOrder = (orderId: string, body: { reason: string; reverseStock: boolean }) =>
  apiRequest(`/api/ops/kitchen/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
    body,
    requireAuth: true,
  });

export const recordFoodWastage = (body: {
  branchId?: string;
  menuItemId?: string | null;
  inventoryItemId?: string | null;
  itemName: string;
  quantity: number;
  unit: string;
  estimatedCost: number;
  reason: string;
  deductFromStore: boolean;
}) => apiRequest('/api/ops/kitchen/wastage', { method: 'POST', body, requireAuth: true });

// -----------------------------------------------------------------------------
// 3. MAINTENANCE MANAGEMENT
// -----------------------------------------------------------------------------

export interface MaintenanceOverviewResponse {
  summary: {
    pendingCount: number;
    assignedCount: number;
    inProgressCount: number;
    completedCount: number;
    verifiedCount: number;
    emergencyCount: number;
    totalRepairCost: number;
    avgCompletionHours: number;
  };
  requests: Array<{
    id: string;
    requestNumber: string;
    branchId: string;
    roomId: string | null;
    facilityArea: string | null;
    category: string;
    title: string;
    description: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'EMERGENCY';
    status: 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'VERIFIED' | 'REJECTED';
    dueDate: string | null;
    workPerformed: string | null;
    laborCost: number;
    materialsCost: number;
    totalCost: number;
    beforePhotos: string[];
    afterPhotos: string[];
    createdAt: string;
    completedAt: string | null;
    verifiedAt: string | null;
    branch: { id: string; name: string };
    room: { id: string; roomNumber: string; floor: string; status: string; category: { name: string } } | null;
    reportedBy: { id: string; fullName: string; role: string };
    assignedTo: { id: string; fullName: string; role: string } | null;
    verifiedBy: { id: string; fullName: string } | null;
    materialsUsed: Array<{
      id: string;
      itemName: string;
      quantity: number;
      unit: string;
      unitCost: number;
      totalCost: number;
      deductedFromStore: boolean;
    }>;
  }>;
  rooms: Array<{
    id: string;
    branchId: string;
    roomNumber: string;
    floor: string;
    status: string;
    category: { name: string };
  }>;
  technicians: Array<{ id: string; fullName: string; role: string; branchId: string | null; phone: string | null }>;
  storeItems: Array<{
    id: string;
    branchId: string;
    name: string;
    unit: string;
    currentStock: number;
    unitCost: number;
  }>;
}

export const fetchMaintenanceOverview = (branchId?: string) =>
  apiRequest<MaintenanceOverviewResponse>(
    `/api/ops/maintenance/overview${buildQuery({ branchId })}`,
    { requireAuth: true }
  );

export const createMaintenanceRequest = (body: {
  branchId?: string;
  roomId?: string | null;
  facilityArea?: string;
  category: string;
  title: string;
  description: string;
  priority: string;
  dueDate?: string;
  beforePhotos?: string[];
}) => apiRequest('/api/ops/maintenance/requests', { method: 'POST', body, requireAuth: true });

export const assignMaintenanceRequest = (
  id: string,
  body: { assignedToId: string; priority?: string; dueDate?: string }
) =>
  apiRequest(`/api/ops/maintenance/requests/${encodeURIComponent(id)}/assign`, {
    method: 'POST',
    body,
    requireAuth: true,
  });

export const acceptMaintenanceRequest = (id: string) =>
  apiRequest(`/api/ops/maintenance/requests/${encodeURIComponent(id)}/accept`, {
    method: 'POST',
    requireAuth: true,
  });

export const addMaintenanceMaterial = (
  id: string,
  body: {
    inventoryItemId?: string | null;
    itemName?: string;
    quantity: number;
    unit: string;
    unitCost: number;
    deductFromStore: boolean;
  }
) =>
  apiRequest(`/api/ops/maintenance/requests/${encodeURIComponent(id)}/materials`, {
    method: 'POST',
    body,
    requireAuth: true,
  });

export const completeMaintenanceRequest = (
  id: string,
  body: { workPerformed: string; laborCost: number; beforePhotos?: string[]; afterPhotos?: string[] }
) =>
  apiRequest(`/api/ops/maintenance/requests/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
    body,
    requireAuth: true,
  });

export const verifyMaintenanceRequest = (
  id: string,
  body: { approved: boolean; restoreRoomAvailable: boolean; note?: string }
) =>
  apiRequest(`/api/ops/maintenance/requests/${encodeURIComponent(id)}/verify`, {
    method: 'POST',
    body,
    requireAuth: true,
  });

// -----------------------------------------------------------------------------
// 4. DIESEL MANAGEMENT
// -----------------------------------------------------------------------------

export interface DieselOverviewResponse {
  summary: {
    totalBalanceLitres: number;
    totalCapacityLitres: number;
    totalPurchasedLitres: number;
    totalConsumedLitres: number;
    totalPurchaseSpend: number;
    totalRunningHours: number;
    abnormalCount: number;
    lowTanksCount: number;
  };
  tanks: Array<{
    id: string;
    branchId: string;
    name: string;
    capacityLitres: number;
    currentBalanceLitres: number;
    lowLevelThresholdLitres: number;
    sensorDeviceId: string | null;
    isLowLevel: boolean;
    branch: { id: string; name: string };
  }>;
  generators: Array<{
    id: string;
    branchId: string;
    name: string;
    ratedCapacityKva: number | null;
    expectedLitresPerHour: number | null;
    currentMeterHours: number;
    branch: { id: string; name: string };
  }>;
  transactions: Array<{
    id: string;
    transactionType: string;
    openingBalance: number;
    quantityLitres: number;
    closingBalance: number;
    supplierName: string | null;
    invoiceNumber: string | null;
    pricePerLitre: number | null;
    totalCost: number;
    runningHours: number | null;
    meterReadingBefore: number | null;
    meterReadingAfter: number | null;
    isAbnormal: boolean;
    abnormalNote: string | null;
    notes: string | null;
    recordedAt: string;
    branch: { id: string; name: string };
    tank: { id: string; name: string };
    generator: { id: string; name: string } | null;
    recordedBy: { id: string; fullName: string };
  }>;
}

export const fetchDieselOverview = (params?: { branchId?: string; period?: string }) =>
  apiRequest<DieselOverviewResponse>(`/api/ops/diesel/overview${buildQuery(params)}`, {
    requireAuth: true,
  });

export const createDieselTank = (body: {
  branchId?: string;
  name: string;
  capacityLitres: number;
  openingBalanceLitres: number;
  lowLevelThresholdLitres: number;
  sensorDeviceId?: string;
}) => apiRequest('/api/ops/diesel/tanks', { method: 'POST', body, requireAuth: true });

export const createDieselGenerator = (body: {
  branchId?: string;
  name: string;
  ratedCapacityKva?: number;
  expectedLitresPerHour?: number;
  currentMeterHours?: number;
}) => apiRequest('/api/ops/diesel/generators', { method: 'POST', body, requireAuth: true });

export const recordDieselPurchase = (body: {
  branchId?: string;
  tankId: string;
  quantityLitres: number;
  pricePerLitre: number;
  supplierName: string;
  invoiceNumber?: string;
  notes?: string;
}) => apiRequest('/api/ops/diesel/purchase', { method: 'POST', body, requireAuth: true });

export const recordDieselConsumption = (body: {
  branchId?: string;
  tankId: string;
  generatorId?: string | null;
  quantityLitres: number;
  runningHours?: number;
  meterReadingBefore?: number;
  meterReadingAfter?: number;
  notes?: string;
}) => apiRequest('/api/ops/diesel/consumption', { method: 'POST', body, requireAuth: true });

export const recordDieselDipReading = (body: {
  branchId?: string;
  tankId: string;
  measuredLitres: number;
  notes?: string;
}) => apiRequest('/api/ops/diesel/dip-reading', { method: 'POST', body, requireAuth: true });

// -----------------------------------------------------------------------------
// 5. ELECTRICITY MANAGEMENT
// -----------------------------------------------------------------------------

export interface ElectricityOverviewResponse {
  summary: {
    totalMeters: number;
    totalGridKwh: number;
    totalGeneratorSubmeterKwh: number;
    totalEstimatedCost: number;
    totalBillsPaid: number;
    abnormalReadingsCount: number;
    totalOutageHours: number;
  };
  branchComparison: Array<{
    branchId: string;
    branchName: string;
    totalKwh: number;
    estimatedCost: number;
    billsPaid: number;
  }>;
  meters: Array<{
    id: string;
    branchId: string;
    name: string;
    meterNumber: string;
    meterType: 'GRID' | 'GENERATOR_SUBMETER' | 'SOLAR';
    tariffPerKwh: number;
    expectedDailyMaxKwh: number | null;
    lastReadingKwh: number;
    branch: { id: string; name: string };
  }>;
  readings: Array<{
    id: string;
    previousReadingKwh: number;
    currentReadingKwh: number;
    unitsConsumedKwh: number;
    tariffPerKwh: number;
    estimatedCost: number;
    isAbnormal: boolean;
    abnormalNote: string | null;
    notes: string | null;
    readingDate: string;
    branch: { id: string; name: string };
    meter: { id: string; name: string; meterNumber: string; meterType: string };
    recordedBy: { id: string; fullName: string };
  }>;
  bills: Array<{
    id: string;
    billingPeriod: string;
    providerName: string;
    unitsBilledKwh: number | null;
    billAmount: number;
    amountPaid: number;
    paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
    paymentMethod: string | null;
    paymentReference: string | null;
    createdAt: string;
    branch: { id: string; name: string };
    meter: { id: string; name: string } | null;
  }>;
  outages: Array<{
    id: string;
    startedAt: string;
    endedAt: string | null;
    durationMinutes: number | null;
    generatorUsed: boolean;
    notes: string | null;
    branch: { id: string; name: string };
    recordedBy: { id: string; fullName: string };
  }>;
}

export const fetchElectricityOverview = (branchId?: string) =>
  apiRequest<ElectricityOverviewResponse>(
    `/api/ops/electricity/overview${buildQuery({ branchId })}`,
    { requireAuth: true }
  );

export const createElectricityMeter = (body: {
  branchId?: string;
  name: string;
  meterNumber: string;
  meterType: 'GRID' | 'GENERATOR_SUBMETER' | 'SOLAR';
  tariffPerKwh: number;
  expectedDailyMaxKwh?: number;
  lastReadingKwh?: number;
}) => apiRequest('/api/ops/electricity/meters', { method: 'POST', body, requireAuth: true });

export const updateElectricityMeter = (
  id: string,
  body: { tariffPerKwh?: number; expectedDailyMaxKwh?: number | null }
) =>
  apiRequest(`/api/ops/electricity/meters/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
    requireAuth: true,
  });

export const recordElectricityReading = (body: {
  branchId?: string;
  meterId: string;
  previousReadingKwh: number;
  currentReadingKwh: number;
  notes?: string;
}) => apiRequest('/api/ops/electricity/readings', { method: 'POST', body, requireAuth: true });

export const recordElectricityBill = (body: {
  branchId?: string;
  meterId?: string | null;
  billingPeriod: string;
  providerName: string;
  unitsBilledKwh?: number;
  billAmount: number;
  amountPaid: number;
  paymentMethod?: string;
  paymentReference?: string;
}) => apiRequest('/api/ops/electricity/bills', { method: 'POST', body, requireAuth: true });

export const recordPowerOutage = (body: {
  branchId?: string;
  startedAt: string;
  endedAt?: string;
  generatorUsed: boolean;
  notes?: string;
}) => apiRequest('/api/ops/electricity/outages', { method: 'POST', body, requireAuth: true });

// -----------------------------------------------------------------------------
// 6. NOTIFICATIONS, AUDIT LOGS & OPERATIONAL REPORTS
// -----------------------------------------------------------------------------

export interface OpsNotificationsResponse {
  unreadCount: number;
  notifications: Array<{
    id: string;
    module: string;
    severity: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
    branch: { id: string; name: string } | null;
  }>;
}

export interface OpsReportsResponse {
  kitchen: {
    totalOrders: number;
    servedOrders: number;
    cancelledOrders: number;
    servedRevenue: number;
    ingredientConsumptionCost: number;
    wastageEntries: number;
    wastageCost: number;
  };
  store: {
    totalItems: number;
    lowStockItems: number;
    inventoryValuation: number;
    totalMovements: number;
    purchasesCost: number;
    pendingAdjustments: number;
    approvedAdjustments: number;
  };
  maintenance: {
    totalRequests: number;
    openRequests: number;
    completedAwaitingVerification: number;
    verifiedRequests: number;
    totalRepairCost: number;
    avgCompletionHours: number;
  };
  diesel: {
    purchasedLitres: number;
    consumedLitres: number;
    purchaseCost: number;
    generatorRunningHours: number;
    abnormalAlerts: number;
  };
  electricity: {
    totalKwh: number;
    estimatedCost: number;
    billsPaid: number;
    abnormalAlerts: number;
  };
  departmentalExpenses: {
    storePurchases: number;
    kitchenWastage: number;
    maintenanceRepairs: number;
    dieselPurchases: number;
    electricityExpenses: number;
    totalOperationalExpense: number;
  };
}

export interface AuditLogEntry {
  id: string;
  module: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  performedByName: string;
  performedByRole: string;
  createdAt: string;
  branch: { id: string; name: string } | null;
}

export const fetchOpsNotifications = () =>
  apiRequest<OpsNotificationsResponse>('/api/ops/hub/notifications', { requireAuth: true });

export const markOpsNotificationRead = (id: string) =>
  apiRequest(`/api/ops/hub/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    requireAuth: true,
  });

export const markAllOpsNotificationsRead = () =>
  apiRequest('/api/ops/hub/notifications/read-all', { method: 'POST', requireAuth: true });

export const fetchOpsReports = (params?: { branchId?: string; startDate?: string; endDate?: string }) =>
  apiRequest<OpsReportsResponse>(`/api/ops/hub/reports${buildQuery(params)}`, {
    requireAuth: true,
  });

export const fetchAuditLogs = (params?: { branchId?: string; module?: string }) =>
  apiRequest<AuditLogEntry[]>(`/api/ops/hub/audit-logs${buildQuery(params)}`, {
    requireAuth: true,
  });
