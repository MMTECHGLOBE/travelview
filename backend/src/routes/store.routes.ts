import { Router, Request, Response, NextFunction } from 'express';
import { InventoryTransactionType } from '@prisma/client';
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
import {
  createOpsNotification,
  ensureDefaultStoreCategories,
  recordAuditLog,
} from '../services/ops-audit.service';
import { convertQuantity, roundMoney, roundQty } from '../services/unit-conversion';
import { successResponse } from '../utils/api-response';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';

export const storeRouter = Router();

storeRouter.use(authenticateJwt, attachStaffProfile, requireStaff);

const idParamSchema = z.object({ id: uuidSchema });

const STORE_READ_ROLES = [
  'super_admin',
  'corporate_viewer',
  'branch_manager',
  'store_manager',
  'procurement',
  'kitchen_manager',
  'kitchen',
  'maintenance_supervisor',
  'maintenance_technician',
  'maintenance',
  'accounts',
] as const;

const STORE_WRITE_ROLES = [
  'super_admin',
  'branch_manager',
  'store_manager',
  'procurement',
] as const;

const APPROVE_ROLES = ['super_admin', 'branch_manager'] as const;

const createCategorySchema = z.object({
  branchId: uuidSchema.optional(),
  name: z.string().min(2).max(120),
});

const createSupplierSchema = z.object({
  branchId: uuidSchema.optional(),
  name: z.string().min(2).max(160),
  phone: z.string().max(40).optional().nullable(),
  email: z.string().email().max(160).optional().or(z.literal('')).nullable(),
  address: z.string().max(400).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

const createItemSchema = z.object({
  branchId: uuidSchema.optional(),
  categoryId: uuidSchema,
  name: z.string().min(2).max(160),
  sku: z.string().max(60).optional().nullable(),
  unit: z.string().min(1).max(30),
  minStockLevel: z.coerce.number().min(0).default(0),
  unitCost: z.coerce.number().min(0).default(0),
  openingStock: z.coerce.number().min(0).default(0),
  supplierId: uuidSchema.optional().nullable(),
});

const updateItemSchema = z.object({
  branchId: uuidSchema.optional(),
  categoryId: uuidSchema.optional(),
  name: z.string().min(2).max(160).optional(),
  sku: z.string().max(60).optional().nullable(),
  unit: z.string().min(1).max(30).optional(),
  minStockLevel: z.coerce.number().min(0).optional(),
  unitCost: z.coerce.number().min(0).optional(),
  isActive: z.boolean().optional(),
});

const stockInSchema = z.object({
  branchId: uuidSchema.optional(),
  itemId: uuidSchema,
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unit: z.string().min(1).max(30).optional(),
  unitCost: z.coerce.number().min(0).optional(),
  supplierId: uuidSchema.optional().nullable(),
  receivedDate: z.string().optional(),
  reason: z.string().min(2).max(400).default('Incoming stock purchase'),
});

const stockOutSchema = z.object({
  branchId: uuidSchema.optional(),
  itemId: uuidSchema,
  transactionType: z.enum([
    'DEPARTMENT_ISSUE',
    'MAINTENANCE_ISSUE',
    'DAMAGED',
    'EXPIRED',
    'WASTAGE',
    'RECONCILIATION',
  ]),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unit: z.string().min(1).max(30).optional(),
  departmentName: z.string().max(120).optional().nullable(),
  reason: z.string().min(2).max(400),
  reconciliationDirection: z.enum(['ADD', 'DEDUCT']).optional(),
});

const requestAdjustmentSchema = z.object({
  branchId: uuidSchema.optional(),
  itemId: uuidSchema,
  requestedQuantityChange: z.coerce
    .number()
    .refine((v) => v !== 0, 'Adjustment quantity cannot be zero'),
  unit: z.string().min(1).max(30).optional(),
  reason: z.string().min(4, 'Please provide a clear reason for this adjustment').max(500),
});

const reviewAdjustmentSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNote: z.string().max(400).optional(),
});

function resolveTargetBranchId(req: Request): string {
  const branchId = req.scopedBranchId || (typeof req.body?.branchId === 'string' ? req.body.branchId : undefined);
  if (!branchId) {
    throw new BadRequestError('Please select a branch for this store operation.');
  }
  return branchId;
}

/**
 * GET /api/ops/store/overview
 */
storeRouter.get(
  '/overview',
  requireRole(...STORE_READ_ROLES),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};

      if (req.scopedBranchId) {
        await ensureDefaultStoreCategories(prisma, req.scopedBranchId);
      } else {
        const allBranches = await prisma.branch.findMany({
          where: { isActive: true },
          select: { id: true },
        });
        await Promise.all(allBranches.map((b) => ensureDefaultStoreCategories(prisma, b.id)));
      }

      const [categories, suppliers, items, transactions, adjustments, menuItems, storeAuditLogs] =
        await Promise.all([
          prisma.storeCategory.findMany({
            where: { ...branchFilter, isActive: true },
            include: { branch: { select: { id: true, name: true } } },
            orderBy: { name: 'asc' },
          }),
          prisma.storeSupplier.findMany({
            where: { ...branchFilter, isActive: true },
            include: { branch: { select: { id: true, name: true } } },
            orderBy: { name: 'asc' },
          }),
          prisma.inventoryItem.findMany({
            where: { ...branchFilter, isActive: true },
            include: {
              category: { select: { id: true, name: true } },
              branch: { select: { id: true, name: true } },
            },
            orderBy: [{ name: 'asc' }],
          }),
          prisma.inventoryTransaction.findMany({
            where: branchFilter,
            include: {
              item: { select: { id: true, name: true, unit: true } },
              branch: { select: { id: true, name: true } },
              supplier: { select: { id: true, name: true } },
              performedBy: { select: { id: true, fullName: true, role: true } },
              approvedBy: { select: { id: true, fullName: true } },
              kitchenOrder: {
                select: {
                  id: true,
                  orderNumber: true,
                  roomOrTable: true,
                  status: true,
                  items: {
                    select: {
                      id: true,
                      itemName: true,
                      quantity: true,
                    },
                  },
                },
              },
              maintenanceRequest: { select: { id: true, requestNumber: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 150,
          }),
          prisma.stockAdjustmentRequest.findMany({
            where: branchFilter,
            include: {
              item: { select: { id: true, name: true, unit: true, currentStock: true } },
              branch: { select: { id: true, name: true } },
              requestedBy: { select: { id: true, fullName: true } },
              reviewedBy: { select: { id: true, fullName: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 60,
          }),
          prisma.menuItem.findMany({
            where: { ...branchFilter, isActive: true },
            include: {
              branch: { select: { id: true, name: true } },
              recipeIngredients: {
                include: {
                  inventoryItem: {
                    select: { id: true, name: true, unit: true, currentStock: true, unitCost: true },
                  },
                },
              },
            },
            orderBy: [{ category: 'asc' }, { name: 'asc' }],
          }),
          prisma.auditLog.findMany({
            where: {
              ...branchFilter,
              OR: [
                { module: 'STORE' },
                { action: { in: ['ORDER_ACCEPTED', 'ORDER_CANCELLED', 'RECIPE_UPDATED', 'MENU_ITEM_CREATED'] } },
              ],
            },
            include: { branch: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 80,
          }),
        ]);

      const mappedItems = items.map((item) => {
        const currentStock = Number(item.currentStock);
        const minStockLevel = Number(item.minStockLevel);
        const unitCost = Number(item.unitCost);
        return {
          ...item,
          currentStock,
          minStockLevel,
          unitCost,
          totalValue: roundMoney(currentStock * unitCost),
          isLowStock: currentStock <= minStockLevel,
        };
      });

      const totalValuation = roundMoney(mappedItems.reduce((sum, i) => sum + i.totalValue, 0));
      const lowStockCount = mappedItems.filter((i) => i.isLowStock).length;
      const pendingAdjustmentsCount = adjustments.filter((a) => a.status === 'PENDING').length;
      const recipesConfiguredCount = menuItems.filter((m) => m.recipeIngredients.length > 0).length;
      const autoDeductions = transactions.filter(
        (t) =>
          t.transactionType === InventoryTransactionType.KITCHEN_DEDUCTION ||
          t.transactionType === InventoryTransactionType.KITCHEN_REVERSAL
      );

      res.json(
        successResponse({
          summary: {
            totalItems: mappedItems.length,
            lowStockCount,
            totalValuation,
            totalSuppliers: suppliers.length,
            pendingAdjustmentsCount,
            recipesConfiguredCount,
            autoDeductionsCount: autoDeductions.length,
          },
          categories,
          suppliers,
          items: mappedItems,
          menuItems: menuItems.map((m) => ({
            ...m,
            price: Number(m.price),
            recipeIngredients: m.recipeIngredients.map((ri) => ({
              ...ri,
              quantity: Number(ri.quantity),
              inventoryItem: {
                ...ri.inventoryItem,
                currentStock: Number(ri.inventoryItem.currentStock),
                unitCost: Number(ri.inventoryItem.unitCost),
              },
            })),
          })),
          transactions: transactions.map((t) => ({
            ...t,
            quantityChange: Number(t.quantityChange),
            previousBalance: Number(t.previousBalance),
            newBalance: Number(t.newBalance),
            unitCost: Number(t.unitCost),
            totalCost: Number(t.totalCost),
          })),
          autoDeductions: autoDeductions.map((t) => ({
            ...t,
            quantityChange: Number(t.quantityChange),
            previousBalance: Number(t.previousBalance),
            newBalance: Number(t.newBalance),
            unitCost: Number(t.unitCost),
            totalCost: Number(t.totalCost),
          })),
          adjustments: adjustments.map((a) => ({
            ...a,
            requestedQuantityChange: Number(a.requestedQuantityChange),
            item: {
              ...a.item,
              currentStock: Number(a.item.currentStock),
            },
          })),
          auditLogs: storeAuditLogs,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/store/categories
 */
storeRouter.post(
  '/categories',
  requireRole(...STORE_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createCategorySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveTargetBranchId(req);
      const staff = req.staff!;
      const name = req.body.name.trim();

      const created = await prisma.storeCategory.create({
        data: { branchId, name, isActive: true },
      });

      await recordAuditLog(prisma, {
        branchId,
        module: 'STORE',
        action: 'CATEGORY_CREATED',
        entityType: 'StoreCategory',
        entityId: created.id,
        summary: `Added store category "${created.name}".`,
        afterData: created,
        staff,
      });

      res.status(201).json(successResponse(created));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/store/suppliers
 */
storeRouter.post(
  '/suppliers',
  requireRole(...STORE_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createSupplierSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveTargetBranchId(req);
      const staff = req.staff!;

      const supplier = await prisma.storeSupplier.create({
        data: {
          branchId,
          name: req.body.name.trim(),
          phone: req.body.phone?.trim() || null,
          email: req.body.email?.trim() || null,
          address: req.body.address?.trim() || null,
          notes: req.body.notes?.trim() || null,
        },
      });

      await recordAuditLog(prisma, {
        branchId,
        module: 'STORE',
        action: 'SUPPLIER_CREATED',
        entityType: 'StoreSupplier',
        entityId: supplier.id,
        summary: `Added store supplier "${supplier.name}".`,
        afterData: supplier,
        staff,
      });

      res.status(201).json(successResponse(supplier));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/store/items
 */
storeRouter.post(
  '/items',
  requireRole(...STORE_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createItemSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveTargetBranchId(req);
      const staff = req.staff!;
      const { categoryId, name, sku, unit, minStockLevel, unitCost, openingStock, supplierId } =
        req.body;

      const category = await prisma.storeCategory.findUnique({ where: { id: categoryId } });
      if (!category || category.branchId !== branchId) {
        throw new BadRequestError('Selected category does not belong to this branch.');
      }

      const created = await prisma.$transaction(async (tx) => {
        const item = await tx.inventoryItem.create({
          data: {
            branchId,
            categoryId,
            name: name.trim(),
            sku: sku?.trim() || null,
            unit: unit.trim(),
            currentStock: openingStock,
            minStockLevel,
            unitCost,
          },
          include: { category: { select: { id: true, name: true } } },
        });

        if (openingStock > 0) {
          await tx.inventoryTransaction.create({
            data: {
              branchId,
              itemId: item.id,
              transactionType: InventoryTransactionType.STOCK_IN,
              quantityChange: openingStock,
              unit: item.unit,
              previousBalance: 0,
              newBalance: openingStock,
              unitCost,
              totalCost: roundMoney(openingStock * unitCost),
              supplierId: supplierId || null,
              receivedDate: new Date(),
              reason: 'Opening stock balance',
              performedById: staff.id,
            },
          });
        }

        await recordAuditLog(tx, {
          branchId,
          module: 'STORE',
          action: 'ITEM_CREATED',
          entityType: 'InventoryItem',
          entityId: item.id,
          summary: `Created store item "${item.name}" (${openingStock} ${item.unit}).`,
          afterData: {
            name: item.name,
            unit: item.unit,
            openingStock,
            minStockLevel,
            unitCost,
          },
          staff,
        });

        return item;
      });

      res.status(201).json(
        successResponse({
          ...created,
          currentStock: Number(created.currentStock),
          minStockLevel: Number(created.minStockLevel),
          unitCost: Number(created.unitCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/ops/store/items/:id
 * Edits authorized metadata ONLY (name, category, sku, minStockLevel, unitCost). Never silently overwrites stock balances.
 */
storeRouter.patch(
  '/items/:id',
  requireRole(...STORE_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: updateItemSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const existing = await prisma.inventoryItem.findUnique({ where: { id: req.params.id } });
      if (!existing) throw new NotFoundError('Store item not found.');
      if (req.scopedBranchId && existing.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Store item not found in your branch.');
      }

      const updated = await prisma.inventoryItem.update({
        where: { id: existing.id },
        data: {
          ...(req.body.categoryId !== undefined ? { categoryId: req.body.categoryId } : {}),
          ...(req.body.name !== undefined ? { name: req.body.name.trim() } : {}),
          ...(req.body.sku !== undefined ? { sku: req.body.sku?.trim() || null } : {}),
          ...(req.body.unit !== undefined ? { unit: req.body.unit.trim() } : {}),
          ...(req.body.minStockLevel !== undefined ? { minStockLevel: req.body.minStockLevel } : {}),
          ...(req.body.unitCost !== undefined ? { unitCost: req.body.unitCost } : {}),
          ...(req.body.isActive !== undefined ? { isActive: req.body.isActive } : {}),
        },
      });

      await recordAuditLog(prisma, {
        branchId: existing.branchId,
        module: 'STORE',
        action: 'ITEM_UPDATED',
        entityType: 'InventoryItem',
        entityId: existing.id,
        summary: `Updated store item details for "${updated.name}".`,
        beforeData: {
          name: existing.name,
          minStockLevel: Number(existing.minStockLevel),
          unitCost: Number(existing.unitCost),
        },
        afterData: {
          name: updated.name,
          minStockLevel: Number(updated.minStockLevel),
          unitCost: Number(updated.unitCost),
        },
        staff,
      });

      res.json(
        successResponse({
          ...updated,
          currentStock: Number(updated.currentStock),
          minStockLevel: Number(updated.minStockLevel),
          unitCost: Number(updated.unitCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/store/stock-in
 * Atomic incoming stock receipt with automatic unit conversion.
 */
storeRouter.post(
  '/stock-in',
  requireRole(...STORE_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: stockInSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { itemId, quantity, unit, unitCost, supplierId, receivedDate, reason } = req.body;

      const result = await prisma.$transaction(async (tx) => {
        const item = await tx.inventoryItem.findUnique({ where: { id: itemId } });
        if (!item) throw new NotFoundError('Store item not found.');
        if (req.scopedBranchId && item.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Store item not found in your branch.');
        }

        const convertedQty = convertQuantity(quantity, unit || item.unit, item.unit);
        const previousBalance = Number(item.currentStock);
        const newBalance = roundQty(previousBalance + convertedQty);
        const resolvedUnitCost = unitCost !== undefined ? unitCost : Number(item.unitCost);
        const totalCost = roundMoney(convertedQty * resolvedUnitCost);

        const updatedItem = await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            currentStock: newBalance,
            ...(unitCost !== undefined ? { unitCost: resolvedUnitCost } : {}),
          },
        });

        const transaction = await tx.inventoryTransaction.create({
          data: {
            branchId: item.branchId,
            itemId: item.id,
            transactionType: InventoryTransactionType.STOCK_IN,
            quantityChange: convertedQty,
            unit: item.unit,
            previousBalance,
            newBalance,
            unitCost: resolvedUnitCost,
            totalCost,
            supplierId: supplierId || null,
            receivedDate: receivedDate ? new Date(receivedDate) : new Date(),
            reason: reason.trim(),
            performedById: staff.id,
          },
        });

        await recordAuditLog(tx, {
          branchId: item.branchId,
          module: 'STORE',
          action: 'STOCK_RECEIVED',
          entityType: 'InventoryItem',
          entityId: item.id,
          summary: `Received ${convertedQty} ${item.unit} of "${item.name}" (${previousBalance} -> ${newBalance} ${item.unit}).`,
          beforeData: { currentStock: previousBalance },
          afterData: { currentStock: newBalance, totalCost },
          staff,
        });

        return { item: updatedItem, transaction };
      });

      res.status(201).json(
        successResponse({
          item: {
            ...result.item,
            currentStock: Number(result.item.currentStock),
            minStockLevel: Number(result.item.minStockLevel),
            unitCost: Number(result.item.unitCost),
          },
          transaction: {
            ...result.transaction,
            quantityChange: Number(result.transaction.quantityChange),
            previousBalance: Number(result.transaction.previousBalance),
            newBalance: Number(result.transaction.newBalance),
            totalCost: Number(result.transaction.totalCost),
          },
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/store/issue
 * Atomic stock issue to departments, maintenance, damaged, expired, wastage, or reconciliation.
 */
storeRouter.post(
  '/issue',
  requireRole(...STORE_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: stockOutSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const {
        itemId,
        transactionType,
        quantity,
        unit,
        departmentName,
        reason,
        reconciliationDirection,
      } = req.body;

      const result = await prisma.$transaction(async (tx) => {
        const item = await tx.inventoryItem.findUnique({ where: { id: itemId } });
        if (!item) throw new NotFoundError('Store item not found.');
        if (req.scopedBranchId && item.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Store item not found in your branch.');
        }

        const convertedQty = convertQuantity(quantity, unit || item.unit, item.unit);
        const isAddition = transactionType === 'RECONCILIATION' && reconciliationDirection === 'ADD';
        const signedChange = isAddition ? convertedQty : -convertedQty;

        const previousBalance = Number(item.currentStock);
        const newBalance = roundQty(previousBalance + signedChange);

        if (newBalance < 0) {
          throw new ConflictError(
            `Not enough "${item.name}" in store. Available: ${previousBalance} ${item.unit}, requested: ${convertedQty} ${item.unit}.`
          );
        }

        const unitCost = Number(item.unitCost);
        const totalCost = roundMoney(Math.abs(convertedQty) * unitCost);

        const updatedItem = await tx.inventoryItem.update({
          where: { id: item.id },
          data: { currentStock: newBalance },
        });

        const transaction = await tx.inventoryTransaction.create({
          data: {
            branchId: item.branchId,
            itemId: item.id,
            transactionType: transactionType as InventoryTransactionType,
            quantityChange: signedChange,
            unit: item.unit,
            previousBalance,
            newBalance,
            unitCost,
            totalCost,
            departmentName: departmentName?.trim() || null,
            reason: reason.trim(),
            performedById: staff.id,
          },
        });

        if (newBalance <= Number(item.minStockLevel)) {
          await createOpsNotification(tx, {
            branchId: item.branchId,
            targetRoles: ['super_admin', 'branch_manager', 'store_manager', 'procurement'],
            module: 'STORE',
            severity: 'WARNING',
            title: `Low Stock Alert: ${item.name}`,
            message: `${item.name} is down to ${newBalance} ${item.unit} (minimum level: ${Number(item.minStockLevel)} ${item.unit}).`,
            entityType: 'InventoryItem',
            entityId: item.id,
          });
        }

        await recordAuditLog(tx, {
          branchId: item.branchId,
          module: 'STORE',
          action: transactionType,
          entityType: 'InventoryItem',
          entityId: item.id,
          summary: `${transactionType}: ${signedChange > 0 ? '+' : ''}${signedChange} ${item.unit} of "${item.name}" (${previousBalance} -> ${newBalance}). Reason: ${reason.trim()}`,
          beforeData: { currentStock: previousBalance },
          afterData: { currentStock: newBalance },
          staff,
        });

        return { item: updatedItem, transaction };
      });

      res.status(201).json(
        successResponse({
          item: {
            ...result.item,
            currentStock: Number(result.item.currentStock),
            minStockLevel: Number(result.item.minStockLevel),
            unitCost: Number(result.item.unitCost),
          },
          transaction: {
            ...result.transaction,
            quantityChange: Number(result.transaction.quantityChange),
            previousBalance: Number(result.transaction.previousBalance),
            newBalance: Number(result.transaction.newBalance),
            totalCost: Number(result.transaction.totalCost),
          },
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/store/adjustments/request
 * Exceptional stock adjustment requiring manager/super_admin approval.
 */
storeRouter.post(
  '/adjustments/request',
  requireRole(...STORE_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: requestAdjustmentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { itemId, requestedQuantityChange, unit, reason } = req.body;

      const item = await prisma.inventoryItem.findUnique({ where: { id: itemId } });
      if (!item) throw new NotFoundError('Store item not found.');
      if (req.scopedBranchId && item.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Store item not found in your branch.');
      }

      const convertedChange = convertQuantity(
        Math.abs(requestedQuantityChange),
        unit || item.unit,
        item.unit
      );
      const signedChange = requestedQuantityChange >= 0 ? convertedChange : -convertedChange;

      const adjustment = await prisma.stockAdjustmentRequest.create({
        data: {
          branchId: item.branchId,
          itemId: item.id,
          requestedQuantityChange: signedChange,
          unit: item.unit,
          reason: reason.trim(),
          requestedById: staff.id,
        },
      });

      await createOpsNotification(prisma, {
        branchId: item.branchId,
        targetRoles: ['super_admin', 'branch_manager'],
        module: 'STORE',
        severity: 'WARNING',
        title: `Stock Adjustment Approval Needed`,
        message: `${staff.fullName} requested ${signedChange > 0 ? '+' : ''}${signedChange} ${item.unit} adjustment on ${item.name}.`,
        entityType: 'StockAdjustmentRequest',
        entityId: adjustment.id,
      });

      await recordAuditLog(prisma, {
        branchId: item.branchId,
        module: 'STORE',
        action: 'ADJUSTMENT_REQUESTED',
        entityType: 'StockAdjustmentRequest',
        entityId: adjustment.id,
        summary: `Requested exceptional stock adjustment of ${signedChange > 0 ? '+' : ''}${signedChange} ${item.unit} on "${item.name}".`,
        afterData: { requestedQuantityChange: signedChange, reason: reason.trim() },
        staff,
      });

      res.status(201).json(
        successResponse({
          ...adjustment,
          requestedQuantityChange: Number(adjustment.requestedQuantityChange),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/store/adjustments/:id/review
 * Authorized approval/rejection of exceptional stock adjustments.
 */
storeRouter.post(
  '/adjustments/:id/review',
  requireRole(...APPROVE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: reviewAdjustmentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { decision, reviewNote } = req.body;

      const updated = await prisma.$transaction(async (tx) => {
        const adj = await tx.stockAdjustmentRequest.findUnique({
          where: { id: req.params.id },
          include: { item: true },
        });
        if (!adj) throw new NotFoundError('Adjustment request not found.');
        if (req.scopedBranchId && adj.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Adjustment request not found in your branch.');
        }
        if (adj.status !== 'PENDING') {
          throw new ConflictError('This adjustment request has already been reviewed.');
        }

        if (decision === 'APPROVED') {
          const previousBalance = Number(adj.item.currentStock);
          const change = Number(adj.requestedQuantityChange);
          const newBalance = roundQty(previousBalance + change);
          if (newBalance < 0) {
            throw new ConflictError(
              `Cannot approve: resulting stock for "${adj.item.name}" would be negative (${newBalance} ${adj.item.unit}).`
            );
          }

          await tx.inventoryItem.update({
            where: { id: adj.itemId },
            data: { currentStock: newBalance },
          });

          await tx.inventoryTransaction.create({
            data: {
              branchId: adj.branchId,
              itemId: adj.itemId,
              transactionType: InventoryTransactionType.ADJUSTMENT,
              quantityChange: change,
              unit: adj.item.unit,
              previousBalance,
              newBalance,
              unitCost: Number(adj.item.unitCost),
              totalCost: roundMoney(Math.abs(change) * Number(adj.item.unitCost)),
              reason: `Approved adjustment: ${adj.reason}${reviewNote ? ` (${reviewNote.trim()})` : ''}`,
              performedById: adj.requestedById,
              approvedById: staff.id,
            },
          });
        }

        const reviewed = await tx.stockAdjustmentRequest.update({
          where: { id: adj.id },
          data: {
            status: decision,
            reviewedById: staff.id,
            reviewNote: reviewNote?.trim() || null,
            reviewedAt: new Date(),
          },
        });

        await recordAuditLog(tx, {
          branchId: adj.branchId,
          module: 'STORE',
          action: `ADJUSTMENT_${decision}`,
          entityType: 'StockAdjustmentRequest',
          entityId: adj.id,
          summary: `${decision} stock adjustment of ${Number(adj.requestedQuantityChange)} ${adj.unit} on "${adj.item.name}".`,
          afterData: { decision, reviewNote: reviewNote || null },
          staff,
        });

        return reviewed;
      });

      res.json(
        successResponse({
          ...updated,
          requestedQuantityChange: Number(updated.requestedQuantityChange),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
