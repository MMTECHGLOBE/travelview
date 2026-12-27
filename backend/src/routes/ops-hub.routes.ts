import { Router, Request, Response, NextFunction } from 'express';
import { uuidSchema } from '@travelview/shared';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import {
  authenticateJwt,
  attachStaffProfile,
  enforceBranchScope,
  requireRole,
  requireStaff,
} from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { roundMoney } from '../services/unit-conversion';
import { successResponse } from '../utils/api-response';

export const opsHubRouter = Router();

opsHubRouter.use(authenticateJwt, attachStaffProfile, requireStaff);

const idParamSchema = z.object({ id: uuidSchema });

/**
 * GET /api/ops/hub/notifications
 * Returns relevant operational notifications for the logged-in staff member.
 */
opsHubRouter.get('/notifications', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const staff = req.staff!;
    const isCorp = staff.role === 'super_admin' || staff.role === 'corporate_viewer';

    const notifications = await prisma.opsNotification.findMany({
      where: {
        ...(isCorp ? {} : { OR: [{ branchId: staff.branchId }, { branchId: null }] }),
        AND: [
          {
            OR: [
              { targetUserId: staff.id },
              { targetRoles: { has: staff.role } },
              ...(isCorp ? [{ targetRoles: { has: 'super_admin' } }] : []),
            ],
          },
        ],
      },
      include: {
        branch: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    const mapped = notifications.map((n) => ({
      ...n,
      isRead: n.readByIds.includes(staff.id),
    }));

    res.json(
      successResponse({
        unreadCount: mapped.filter((n) => !n.isRead).length,
        notifications: mapped,
      })
    );
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ops/hub/notifications/:id/read
 */
opsHubRouter.post(
  '/notifications/:id/read',
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const existing = await prisma.opsNotification.findUnique({ where: { id: req.params.id } });
      if (existing && !existing.readByIds.includes(staff.id)) {
        await prisma.opsNotification.update({
          where: { id: existing.id },
          data: { readByIds: { push: staff.id } },
        });
      }
      res.json(successResponse({ read: true }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/hub/notifications/read-all
 */
opsHubRouter.post(
  '/notifications/read-all',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const isCorp = staff.role === 'super_admin' || staff.role === 'corporate_viewer';

      const unread = await prisma.opsNotification.findMany({
        where: {
          ...(isCorp ? {} : { OR: [{ branchId: staff.branchId }, { branchId: null }] }),
          NOT: { readByIds: { has: staff.id } },
        },
        select: { id: true },
        take: 100,
      });

      await Promise.all(
        unread.map((u) =>
          prisma.opsNotification.update({
            where: { id: u.id },
            data: { readByIds: { push: staff.id } },
          })
        )
      );

      res.json(successResponse({ markedCount: unread.length }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/ops/hub/audit-logs
 * Immutable read-only audit trail (never editable or deletable via API).
 */
opsHubRouter.get(
  '/audit-logs',
  requireRole('super_admin', 'corporate_viewer', 'branch_manager', 'accounts'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const moduleFilter =
        typeof req.query.module === 'string' && req.query.module !== 'ALL'
          ? { module: req.query.module }
          : {};

      const logs = await prisma.auditLog.findMany({
        where: { ...branchFilter, ...moduleFilter },
        include: {
          branch: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });

      res.json(successResponse(logs));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/ops/hub/reports
 * Unified operational reports across Kitchen, Store, Maintenance, Diesel & Electricity.
 * Supports branchId filter (or all branches for Super Admin) and startDate/endDate range.
 */
opsHubRouter.get(
  '/reports',
  requireRole(
    'super_admin',
    'corporate_viewer',
    'branch_manager',
    'accounts',
    'kitchen_manager',
    'store_manager',
    'maintenance_supervisor',
    'utilities_manager'
  ),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const startDate =
        typeof req.query.startDate === 'string' && req.query.startDate
          ? new Date(`${req.query.startDate}T00:00:00.000Z`)
          : undefined;
      const endDate =
        typeof req.query.endDate === 'string' && req.query.endDate
          ? new Date(`${req.query.endDate}T23:59:59.999Z`)
          : undefined;

      const createdAtFilter =
        startDate || endDate
          ? {
              createdAt: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {};

      const [
        kitchenOrders,
        foodWastage,
        storeItems,
        storeTx,
        adjustments,
        maintenanceReqs,
        dieselTx,
        electricityReadings,
        electricityBills,
      ] = await Promise.all([
        prisma.kitchenOrder.findMany({ where: { ...branchFilter, ...createdAtFilter } }),
        prisma.foodWastageLog.findMany({ where: { ...branchFilter, ...createdAtFilter } }),
        prisma.inventoryItem.findMany({ where: { ...branchFilter, isActive: true } }),
        prisma.inventoryTransaction.findMany({ where: { ...branchFilter, ...createdAtFilter } }),
        prisma.stockAdjustmentRequest.findMany({ where: { ...branchFilter, ...createdAtFilter } }),
        prisma.maintenanceRequest.findMany({ where: { ...branchFilter, ...createdAtFilter } }),
        prisma.dieselTransaction.findMany({
          where: {
            ...branchFilter,
            ...(startDate || endDate
              ? {
                  recordedAt: {
                    ...(startDate ? { gte: startDate } : {}),
                    ...(endDate ? { lte: endDate } : {}),
                  },
                }
              : {}),
          },
        }),
        prisma.electricityReading.findMany({
          where: {
            ...branchFilter,
            ...(startDate || endDate
              ? {
                  readingDate: {
                    ...(startDate ? { gte: startDate } : {}),
                    ...(endDate ? { lte: endDate } : {}),
                  },
                }
              : {}),
          },
        }),
        prisma.electricityBill.findMany({ where: { ...branchFilter, ...createdAtFilter } }),
      ]);

      const kitchenIngredientCost = roundMoney(
        storeTx
          .filter((t) => t.transactionType === 'KITCHEN_DEDUCTION')
          .reduce((s, t) => s + Number(t.totalCost), 0)
      );
      const kitchenWastageCost = roundMoney(
        foodWastage.reduce((s, w) => s + Number(w.estimatedCost), 0)
      );
      const storeValuation = roundMoney(
        storeItems.reduce((s, i) => s + Number(i.currentStock) * Number(i.unitCost), 0)
      );
      const storePurchasesCost = roundMoney(
        storeTx
          .filter((t) => t.transactionType === 'STOCK_IN')
          .reduce((s, t) => s + Number(t.totalCost), 0)
      );
      const maintenanceTotalCost = roundMoney(
        maintenanceReqs.reduce((s, m) => s + Number(m.totalCost), 0)
      );
      const completedMaint = maintenanceReqs.filter((m) => m.completedAt);
      const avgMaintenanceHours =
        completedMaint.length > 0
          ? Math.round(
              (completedMaint.reduce(
                (s, m) => s + (m.completedAt!.getTime() - m.createdAt.getTime()) / 3_600_000,
                0
              ) /
                completedMaint.length) *
                10
            ) / 10
          : 0;
      const dieselPurchaseCost = roundMoney(
        dieselTx
          .filter((d) => d.transactionType === 'PURCHASE')
          .reduce((s, d) => s + Number(d.totalCost), 0)
      );
      const dieselPurchasedLitres = Math.round(
        dieselTx
          .filter((d) => d.transactionType === 'PURCHASE')
          .reduce((s, d) => s + Number(d.quantityLitres), 0) * 100
      ) / 100;
      const dieselConsumedLitres = Math.round(
        dieselTx
          .filter((d) => d.transactionType === 'CONSUMPTION')
          .reduce((s, d) => s + Number(d.quantityLitres), 0) * 100
      ) / 100;
      const generatorRunningHours = Math.round(
        dieselTx
          .filter((d) => d.transactionType === 'CONSUMPTION')
          .reduce((s, d) => s + Number(d.runningHours ?? 0), 0) * 100
      ) / 100;
      const electricityKwh = Math.round(
        electricityReadings.reduce((s, r) => s + Number(r.unitsConsumedKwh), 0) * 100
      ) / 100;
      const electricityEstimatedCost = roundMoney(
        electricityReadings.reduce((s, r) => s + Number(r.estimatedCost), 0)
      );
      const electricityBillsPaid = roundMoney(
        electricityBills.reduce((s, b) => s + Number(b.amountPaid), 0)
      );

      res.json(
        successResponse({
          kitchen: {
            totalOrders: kitchenOrders.length,
            servedOrders: kitchenOrders.filter((o) => o.status === 'SERVED').length,
            cancelledOrders: kitchenOrders.filter((o) => o.status === 'CANCELLED').length,
            servedRevenue: roundMoney(
              kitchenOrders
                .filter((o) => o.status === 'SERVED')
                .reduce((s, o) => s + Number(o.totalAmount), 0)
            ),
            ingredientConsumptionCost: kitchenIngredientCost,
            wastageEntries: foodWastage.length,
            wastageCost: kitchenWastageCost,
          },
          store: {
            totalItems: storeItems.length,
            lowStockItems: storeItems.filter((i) => Number(i.currentStock) <= Number(i.minStockLevel)).length,
            inventoryValuation: storeValuation,
            totalMovements: storeTx.length,
            purchasesCost: storePurchasesCost,
            pendingAdjustments: adjustments.filter((a) => a.status === 'PENDING').length,
            approvedAdjustments: adjustments.filter((a) => a.status === 'APPROVED').length,
          },
          maintenance: {
            totalRequests: maintenanceReqs.length,
            openRequests: maintenanceReqs.filter((m) =>
              ['PENDING', 'ASSIGNED', 'IN_PROGRESS'].includes(m.status)
            ).length,
            completedAwaitingVerification: maintenanceReqs.filter((m) => m.status === 'COMPLETED').length,
            verifiedRequests: maintenanceReqs.filter((m) => m.status === 'VERIFIED').length,
            totalRepairCost: maintenanceTotalCost,
            avgCompletionHours: avgMaintenanceHours,
          },
          diesel: {
            purchasedLitres: dieselPurchasedLitres,
            consumedLitres: dieselConsumedLitres,
            purchaseCost: dieselPurchaseCost,
            generatorRunningHours,
            abnormalAlerts: dieselTx.filter((d) => d.isAbnormal).length,
          },
          electricity: {
            totalKwh: electricityKwh,
            estimatedCost: electricityEstimatedCost,
            billsPaid: electricityBillsPaid,
            abnormalAlerts: electricityReadings.filter((r) => r.isAbnormal).length,
          },
          departmentalExpenses: {
            storePurchases: storePurchasesCost,
            kitchenWastage: kitchenWastageCost,
            maintenanceRepairs: maintenanceTotalCost,
            dieselPurchases: dieselPurchaseCost,
            electricityExpenses: electricityBillsPaid > 0 ? electricityBillsPaid : electricityEstimatedCost,
            totalOperationalExpense: roundMoney(
              storePurchasesCost +
                kitchenWastageCost +
                maintenanceTotalCost +
                dieselPurchaseCost +
                (electricityBillsPaid > 0 ? electricityBillsPaid : electricityEstimatedCost)
            ),
          },
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
