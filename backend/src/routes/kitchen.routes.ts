import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { InventoryTransactionType, KitchenOrderStatus } from '@prisma/client';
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
import { createOpsNotification, recordAuditLog } from '../services/ops-audit.service';
import { convertQuantity, roundMoney, roundQty } from '../services/unit-conversion';
import { successResponse } from '../utils/api-response';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';

export const kitchenRouter = Router();

kitchenRouter.use(authenticateJwt, attachStaffProfile, requireStaff);

const idParamSchema = z.object({ id: uuidSchema });

const KITCHEN_READ_ROLES = [
  'super_admin',
  'corporate_viewer',
  'branch_manager',
  'kitchen_manager',
  'kitchen',
  'waiter',
  'food_and_beverage',
  'front_desk',
] as const;

const ORDER_CREATE_ROLES = [
  'super_admin',
  'branch_manager',
  'kitchen_manager',
  'waiter',
  'food_and_beverage',
  'front_desk',
] as const;

const KITCHEN_PROCESS_ROLES = [
  'super_admin',
  'branch_manager',
  'kitchen_manager',
  'kitchen',
] as const;

const ORDER_SERVE_ROLES = [
  'super_admin',
  'branch_manager',
  'kitchen_manager',
  'waiter',
  'food_and_beverage',
] as const;

const RECIPE_WRITE_ROLES = [
  'super_admin',
  'branch_manager',
  'store_manager',
] as const;

const MENU_CREATE_ROLES = [
  'super_admin',
  'branch_manager',
  'store_manager',
  'kitchen_manager',
] as const;

const createMenuItemSchema = z.object({
  branchId: uuidSchema.optional(),
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(80).default('Main Course'),
  price: z.coerce.number().min(0),
  description: z.string().max(400).optional().nullable(),
});

const updateRecipeSchema = z.object({
  branchId: uuidSchema.optional(),
  ingredients: z.array(
    z.object({
      inventoryItemId: uuidSchema,
      quantity: z.coerce.number().positive('Ingredient quantity must be positive'),
      unit: z.string().min(1).max(30),
    })
  ),
});

const createOrderSchema = z.object({
  branchId: uuidSchema.optional(),
  roomOrTable: z.string().min(1, 'Room or table is required').max(120),
  guestName: z.string().max(150).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        menuItemId: uuidSchema.optional().nullable(),
        itemName: z.string().min(1).max(160).optional(),
        quantity: z.coerce.number().int().min(1).max(500),
        unitPrice: z.coerce.number().min(0).optional(),
      })
    )
    .min(1, 'Please add at least one item to the order'),
});

const rejectOrderSchema = z.object({
  reason: z.string().min(2, 'Please provide a reason for rejecting this order').max(400),
});

const statusUpdateSchema = z.object({
  status: z.enum(['PREPARING', 'READY', 'SERVED']),
});

const cancelOrderSchema = z.object({
  reason: z.string().min(2, 'Please provide a cancellation reason').max(400),
  reverseStock: z.boolean().default(false),
});

const recordWastageSchema = z.object({
  branchId: uuidSchema.optional(),
  menuItemId: uuidSchema.optional().nullable(),
  inventoryItemId: uuidSchema.optional().nullable(),
  itemName: z.string().min(2).max(160),
  quantity: z.coerce.number().positive(),
  unit: z.string().min(1).max(30),
  estimatedCost: z.coerce.number().min(0).default(0),
  reason: z.string().min(3).max(400),
  deductFromStore: z.boolean().default(false),
});

function generateOrderNumber(branchSlug: string): string {
  const prefix = branchSlug.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'TVH';
  const yr = new Date().getUTCFullYear();
  const rnd = crypto.randomInt(1000, 9999);
  return `KOT-${prefix}-${yr}-${rnd}`;
}

function resolveBranchId(req: Request): string {
  const branchId =
    req.scopedBranchId || (typeof req.body?.branchId === 'string' ? req.body.branchId : undefined);
  if (!branchId) {
    throw new BadRequestError('Please select a branch for this kitchen operation.');
  }
  return branchId;
}

/**
 * GET /api/ops/kitchen/overview
 */
kitchenRouter.get(
  '/overview',
  requireRole(...KITCHEN_READ_ROLES),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};

      const [orders, menuItems, storeItems, wastageLogs, consumptionHistory] = await Promise.all([
        prisma.kitchenOrder.findMany({
          where: branchFilter,
          include: {
            branch: { select: { id: true, name: true } },
            createdBy: { select: { id: true, fullName: true, role: true } },
            acceptedBy: { select: { id: true, fullName: true } },
            servedBy: { select: { id: true, fullName: true } },
            items: {
              include: {
                menuItem: {
                  select: {
                    id: true,
                    name: true,
                    recipeIngredients: {
                      include: {
                        inventoryItem: { select: { id: true, name: true, unit: true, currentStock: true } },
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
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
        prisma.inventoryItem.findMany({
          where: { ...branchFilter, isActive: true },
          select: { id: true, branchId: true, name: true, unit: true, currentStock: true, unitCost: true },
          orderBy: { name: 'asc' },
        }),
        prisma.foodWastageLog.findMany({
          where: branchFilter,
          include: {
            branch: { select: { id: true, name: true } },
            recordedBy: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 60,
        }),
        prisma.inventoryTransaction.findMany({
          where: {
            ...branchFilter,
            transactionType: { in: ['KITCHEN_DEDUCTION', 'KITCHEN_REVERSAL'] },
          },
          include: {
            item: { select: { id: true, name: true, unit: true } },
            branch: { select: { id: true, name: true } },
            kitchenOrder: { select: { id: true, orderNumber: true, roomOrTable: true } },
            performedBy: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
      ]);

      const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
      const activeCount = orders.filter((o) =>
        ['ACCEPTED', 'PREPARING', 'READY'].includes(o.status)
      ).length;
      const servedRevenue = roundMoney(
        orders
          .filter((o) => o.status === 'SERVED')
          .reduce((sum, o) => sum + Number(o.totalAmount), 0)
      );
      const wastageCost = roundMoney(
        wastageLogs.reduce((sum, w) => sum + Number(w.estimatedCost), 0)
      );

      res.json(
        successResponse({
          summary: {
            pendingCount,
            activeCount,
            servedCount: orders.filter((o) => o.status === 'SERVED').length,
            servedRevenue,
            menuItemCount: menuItems.length,
            wastageCost,
          },
          orders: orders.map((o) => ({
            ...o,
            totalAmount: Number(o.totalAmount),
            items: o.items.map((it) => ({
              ...it,
              unitPrice: Number(it.unitPrice),
              subtotal: Number(it.subtotal),
            })),
          })),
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
          storeItems: storeItems.map((s) => ({
            ...s,
            currentStock: Number(s.currentStock),
            unitCost: Number(s.unitCost),
          })),
          wastageLogs: wastageLogs.map((w) => ({
            ...w,
            quantity: Number(w.quantity),
            estimatedCost: Number(w.estimatedCost),
          })),
          consumptionHistory: consumptionHistory.map((c) => ({
            ...c,
            quantityChange: Number(c.quantityChange),
            previousBalance: Number(c.previousBalance),
            newBalance: Number(c.newBalance),
            totalCost: Number(c.totalCost),
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/kitchen/menu-items
 */
kitchenRouter.post(
  '/menu-items',
  requireRole(...MENU_CREATE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createMenuItemSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;

      const created = await prisma.menuItem.create({
        data: {
          branchId,
          name: req.body.name.trim(),
          category: req.body.category.trim(),
          price: req.body.price,
          description: req.body.description?.trim() || null,
        },
      });

      await recordAuditLog(prisma, {
        branchId,
        module: 'KITCHEN',
        action: 'MENU_ITEM_CREATED',
        entityType: 'MenuItem',
        entityId: created.id,
        summary: `Added menu item "${created.name}" (NGN ${Number(created.price)}).`,
        afterData: { name: created.name, price: Number(created.price) },
        staff,
      });

      res.status(201).json(successResponse({ ...created, price: Number(created.price) }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/ops/kitchen/menu-items/:id/recipe
 * Authorized kitchen managers ONLY define ingredients & quantities per plate.
 */
kitchenRouter.put(
  '/menu-items/:id/recipe',
  requireRole(...RECIPE_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: updateRecipeSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const menuItem = await prisma.menuItem.findUnique({
        where: { id: req.params.id },
        include: { recipeIngredients: true },
      });
      if (!menuItem) throw new NotFoundError('Menu item not found.');
      if (req.scopedBranchId && menuItem.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Menu item not found in your branch.');
      }

      const ingredients = req.body.ingredients as Array<{
        inventoryItemId: string;
        quantity: number;
        unit: string;
      }>;

      // Verify all inventory items belong to the same branch and have compatible units
      const invIds = ingredients.map((i) => i.inventoryItemId);
      const invItems = await prisma.inventoryItem.findMany({
        where: { id: { in: invIds }, branchId: menuItem.branchId },
      });
      const invMap = new Map(invItems.map((i) => [i.id, i]));

      for (const ing of ingredients) {
        const inv = invMap.get(ing.inventoryItemId);
        if (!inv) {
          throw new BadRequestError('One or more selected store ingredients do not belong to this branch.');
        }
        // Validate unit compatibility now so recipe acceptance never fails due to unit mismatch
        convertQuantity(ing.quantity, ing.unit, inv.unit);
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.recipeIngredient.deleteMany({ where: { menuItemId: menuItem.id } });
        if (ingredients.length > 0) {
          await tx.recipeIngredient.createMany({
            data: ingredients.map((ing) => ({
              menuItemId: menuItem.id,
              inventoryItemId: ing.inventoryItemId,
              quantity: ing.quantity,
              unit: ing.unit.trim(),
            })),
          });
        }

        const refreshed = await tx.menuItem.findUniqueOrThrow({
          where: { id: menuItem.id },
          include: {
            recipeIngredients: {
              include: {
                inventoryItem: { select: { id: true, name: true, unit: true, currentStock: true } },
              },
            },
          },
        });

        await recordAuditLog(tx, {
          branchId: menuItem.branchId,
          module: 'STORE',
          action: 'RECIPE_UPDATED',
          entityType: 'MenuItem',
          entityId: menuItem.id,
          summary: `Store Manager/Admin updated recipe for "${menuItem.name}" (${ingredients.length} ingredients per plate).`,
          beforeData: menuItem.recipeIngredients.map((r) => ({
            inventoryItemId: r.inventoryItemId,
            quantity: Number(r.quantity),
            unit: r.unit,
          })),
          afterData: ingredients,
          staff,
        });

        return refreshed;
      });

      res.json(
        successResponse({
          ...updated,
          price: Number(updated.price),
          recipeIngredients: updated.recipeIngredients.map((ri) => ({
            ...ri,
            quantity: Number(ri.quantity),
            inventoryItem: {
              ...ri.inventoryItem,
              currentStock: Number(ri.inventoryItem.currentStock),
            },
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/kitchen/orders
 * Waiter / Front Desk / Manager places a food order (status = PENDING).
 */
kitchenRouter.post(
  '/orders',
  requireRole(...ORDER_CREATE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createOrderSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;
      const { roomOrTable, guestName, notes, items } = req.body as {
        roomOrTable: string;
        guestName?: string | null;
        notes?: string | null;
        items: Array<{
          menuItemId?: string | null;
          itemName?: string;
          quantity: number;
          unitPrice?: number;
        }>;
      };

      const branch = await prisma.branch.findUnique({ where: { id: branchId } });
      if (!branch) throw new NotFoundError('Branch not found.');

      const menuIds = items.map((i) => i.menuItemId).filter((v): v is string => Boolean(v));
      const menuRecords =
        menuIds.length > 0
          ? await prisma.menuItem.findMany({ where: { id: { in: menuIds }, branchId } })
          : [];
      const menuMap = new Map(menuRecords.map((m) => [m.id, m]));

      const preparedItems = items.map((it) => {
        if (it.menuItemId) {
          const m = menuMap.get(it.menuItemId);
          if (!m) {
            throw new BadRequestError('Selected menu item was not found in this branch.');
          }
          const unitPrice = Number(m.price);
          return {
            menuItemId: m.id,
            itemName: m.name,
            quantity: it.quantity,
            unitPrice,
            subtotal: roundMoney(unitPrice * it.quantity),
          };
        }
        const name = it.itemName?.trim();
        if (!name) throw new BadRequestError('Each order item needs a menu item or item name.');
        const unitPrice = it.unitPrice ?? 0;
        return {
          menuItemId: null,
          itemName: name,
          quantity: it.quantity,
          unitPrice,
          subtotal: roundMoney(unitPrice * it.quantity),
        };
      });

      const totalAmount = roundMoney(preparedItems.reduce((sum, i) => sum + i.subtotal, 0));
      const orderNumber = generateOrderNumber(branch.slug);

      const created = await prisma.$transaction(async (tx) => {
        const order = await tx.kitchenOrder.create({
          data: {
            orderNumber,
            branchId,
            roomOrTable: roomOrTable.trim(),
            guestName: guestName?.trim() || null,
            notes: notes?.trim() || null,
            status: KitchenOrderStatus.PENDING,
            totalAmount,
            createdById: staff.id,
            items: { create: preparedItems },
          },
          include: { items: true },
        });

        await createOpsNotification(tx, {
          branchId,
          targetRoles: ['super_admin', 'branch_manager', 'kitchen_manager', 'kitchen'],
          module: 'KITCHEN',
          severity: 'INFO',
          title: `New Kitchen Order ${order.orderNumber}`,
          message: `${staff.fullName} placed an order for ${order.roomOrTable}: ${preparedItems
            .map((i) => `${i.quantity}x ${i.itemName}`)
            .join(', ')}.`,
          entityType: 'KitchenOrder',
          entityId: order.id,
        });

        await recordAuditLog(tx, {
          branchId,
          module: 'KITCHEN',
          action: 'ORDER_CREATED',
          entityType: 'KitchenOrder',
          entityId: order.id,
          summary: `Placed order ${order.orderNumber} for ${order.roomOrTable} (${preparedItems.length} item line(s)).`,
          afterData: { orderNumber: order.orderNumber, totalAmount, items: preparedItems },
          staff,
        });

        return order;
      });

      res.status(201).json(
        successResponse({
          ...created,
          totalAmount: Number(created.totalAmount),
          items: created.items.map((it) => ({
            ...it,
            unitPrice: Number(it.unitPrice),
            subtotal: Number(it.subtotal),
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/kitchen/orders/:id/accept
 * ATOMIC ACCEPTANCE + SINGLE RECIPE STOCK DEDUCTION:
 * - Acquires transaction-scoped advisory lock on the order + branch store
 * - Prevents duplicate deductions (checks status === PENDING && !stockDeducted)
 * - Checks availability for ALL recipe ingredients BEFORE deducting
 * - Deducts exact recipe quantity * order quantity (with unit conversion)
 */
kitchenRouter.post(
  '/orders/:id/accept',
  requireRole(...KITCHEN_PROCESS_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const orderId = req.params.id;

      const accepted = await prisma.$transaction(async (tx) => {
        // Serialize concurrent acceptance attempts for the same order
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`kitchen_order:${orderId}`}))`;

        const order = await tx.kitchenOrder.findUnique({
          where: { id: orderId },
          include: {
            items: {
              include: {
                menuItem: {
                  include: {
                    recipeIngredients: {
                      include: { inventoryItem: true },
                    },
                  },
                },
              },
            },
          },
        });

        if (!order) throw new NotFoundError('Kitchen order not found.');
        if (req.scopedBranchId && order.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Kitchen order not found in your branch.');
        }

        if (order.stockDeducted || order.status !== KitchenOrderStatus.PENDING) {
          throw new ConflictError(
            `Order ${order.orderNumber} is already "${order.status}" and cannot be accepted again.`
          );
        }

        // Lock branch inventory operations while checking & deducting
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`branch_store:${order.branchId}`}))`;

        // Aggregate required ingredients across every item line in the order
        const requiredByItemId = new Map<
          string,
          {
            inventoryItemId: string;
            name: string;
            storeUnit: string;
            requiredQty: number;
          }
        >();

        for (const line of order.items) {
          const recipe = line.menuItem?.recipeIngredients ?? [];
          for (const ing of recipe) {
            const perPlateConverted = convertQuantity(
              Number(ing.quantity),
              ing.unit,
              ing.inventoryItem.unit
            );
            const lineTotal = roundQty(perPlateConverted * line.quantity);
            const prev = requiredByItemId.get(ing.inventoryItemId);
            if (prev) {
              prev.requiredQty = roundQty(prev.requiredQty + lineTotal);
            } else {
              requiredByItemId.set(ing.inventoryItemId, {
                inventoryItemId: ing.inventoryItemId,
                name: ing.inventoryItem.name,
                storeUnit: ing.inventoryItem.unit,
                requiredQty: lineTotal,
              });
            }
          }
        }

        const requiredList = Array.from(requiredByItemId.values());

        // Fetch fresh balances inside the lock and check availability BEFORE deducting anything
        const freshItems =
          requiredList.length > 0
            ? await tx.inventoryItem.findMany({
                where: {
                  id: { in: requiredList.map((r) => r.inventoryItemId) },
                  branchId: order.branchId,
                },
              })
            : [];
        const freshMap = new Map(freshItems.map((f) => [f.id, f]));

        const shortages: string[] = [];
        for (const reqIng of requiredList) {
          const inv = freshMap.get(reqIng.inventoryItemId);
          const available = inv ? Number(inv.currentStock) : 0;
          if (!inv || available < reqIng.requiredQty) {
            shortages.push(
              `${reqIng.name}: need ${reqIng.requiredQty} ${reqIng.storeUnit}, only ${available} ${reqIng.storeUnit} available`
            );
          }
        }

        if (shortages.length > 0) {
          throw new ConflictError(
            `Cannot accept order ${order.orderNumber} — not enough ingredients in store: ${shortages.join('; ')}`,
            'INSUFFICIENT_INGREDIENTS'
          );
        }

        const dishesSummary = order.items
          .map((l) => `${l.quantity}x ${l.itemName}`)
          .join(', ');

        // Perform exact deductions & record each transaction
        const deductionsSummary: Array<{
          itemId: string;
          name: string;
          deducted: number;
          unit: string;
          newBalance: number;
        }> = [];

        for (const reqIng of requiredList) {
          const inv = freshMap.get(reqIng.inventoryItemId)!;
          const previousBalance = Number(inv.currentStock);
          const newBalance = roundQty(previousBalance - reqIng.requiredQty);
          const unitCost = Number(inv.unitCost);
          const totalCost = roundMoney(reqIng.requiredQty * unitCost);

          await tx.inventoryItem.update({
            where: { id: inv.id },
            data: { currentStock: newBalance },
          });

          await tx.inventoryTransaction.create({
            data: {
              branchId: order.branchId,
              itemId: inv.id,
              transactionType: InventoryTransactionType.KITCHEN_DEDUCTION,
              quantityChange: -reqIng.requiredQty,
              unit: inv.unit,
              previousBalance,
              newBalance,
              unitCost,
              totalCost,
              departmentName: 'Kitchen',
              kitchenOrderId: order.id,
              reason: `Auto-deducted for Order ${order.orderNumber} (${dishesSummary}) — ${order.roomOrTable}`,
              performedById: staff.id,
            },
          });

          deductionsSummary.push({
            itemId: inv.id,
            name: inv.name,
            deducted: reqIng.requiredQty,
            unit: inv.unit,
            newBalance,
          });

          if (newBalance <= Number(inv.minStockLevel)) {
            await createOpsNotification(tx, {
              branchId: order.branchId,
              targetRoles: ['super_admin', 'branch_manager', 'store_manager', 'procurement'],
              module: 'STORE',
              severity: 'WARNING',
              title: `Low Stock Alert: ${inv.name}`,
              message: `${inv.name} reached ${newBalance} ${inv.unit} after Kitchen Order ${order.orderNumber} (min: ${Number(inv.minStockLevel)} ${inv.unit}).`,
              entityType: 'InventoryItem',
              entityId: inv.id,
            });
          }
        }

        const updatedOrder = await tx.kitchenOrder.update({
          where: { id: order.id },
          data: {
            status: KitchenOrderStatus.ACCEPTED,
            stockDeducted: true,
            stockDeductedAt: new Date(),
            acceptedById: staff.id,
          },
          include: { items: true },
        });

        await createOpsNotification(tx, {
          branchId: order.branchId,
          targetRoles: ['waiter', 'food_and_beverage', 'branch_manager'],
          targetUserId: order.createdById,
          module: 'KITCHEN',
          severity: 'INFO',
          title: `Order ${order.orderNumber} Accepted`,
          message: `Kitchen accepted order ${order.orderNumber} (${order.roomOrTable})${
            deductionsSummary.length > 0
              ? ` and deducted ${deductionsSummary.length} ingredient(s) from store.`
              : '.'
          }`,
          entityType: 'KitchenOrder',
          entityId: order.id,
        });

        await recordAuditLog(tx, {
          branchId: order.branchId,
          module: 'KITCHEN',
          action: 'ORDER_ACCEPTED',
          entityType: 'KitchenOrder',
          entityId: order.id,
          summary: `Accepted order ${order.orderNumber} and deducted ${deductionsSummary.length} ingredient(s) from store.`,
          afterData: { status: 'ACCEPTED', deductions: deductionsSummary },
          staff,
        });

        return { order: updatedOrder, deductions: deductionsSummary };
      });

      res.json(
        successResponse({
          order: {
            ...accepted.order,
            totalAmount: Number(accepted.order.totalAmount),
          },
          deductions: accepted.deductions,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/kitchen/orders/:id/reject
 */
kitchenRouter.post(
  '/orders/:id/reject',
  requireRole(...KITCHEN_PROCESS_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: rejectOrderSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const order = await prisma.kitchenOrder.findUnique({ where: { id: req.params.id } });
      if (!order) throw new NotFoundError('Kitchen order not found.');
      if (req.scopedBranchId && order.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Kitchen order not found in your branch.');
      }
      if (order.status !== 'PENDING') {
        throw new ConflictError('Only pending orders can be rejected.');
      }

      const updated = await prisma.kitchenOrder.update({
        where: { id: order.id },
        data: {
          status: KitchenOrderStatus.REJECTED,
          rejectionReason: req.body.reason.trim(),
        },
      });

      await createOpsNotification(prisma, {
        branchId: order.branchId,
        targetRoles: ['waiter', 'food_and_beverage'],
        targetUserId: order.createdById,
        module: 'KITCHEN',
        severity: 'WARNING',
        title: `Order ${order.orderNumber} Rejected`,
        message: `Kitchen rejected order ${order.orderNumber} (${order.roomOrTable}): ${req.body.reason.trim()}`,
        entityType: 'KitchenOrder',
        entityId: order.id,
      });

      await recordAuditLog(prisma, {
        branchId: order.branchId,
        module: 'KITCHEN',
        action: 'ORDER_REJECTED',
        entityType: 'KitchenOrder',
        entityId: order.id,
        summary: `Rejected order ${order.orderNumber}: ${req.body.reason.trim()}`,
        staff,
      });

      res.json(successResponse({ ...updated, totalAmount: Number(updated.totalAmount) }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/kitchen/orders/:id/status
 * Controlled status transitions: ACCEPTED -> PREPARING -> READY -> SERVED
 */
kitchenRouter.post(
  '/orders/:id/status',
  requireRole(...KITCHEN_PROCESS_ROLES, ...ORDER_SERVE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: statusUpdateSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const nextStatus = req.body.status as 'PREPARING' | 'READY' | 'SERVED';

      const order = await prisma.kitchenOrder.findUnique({ where: { id: req.params.id } });
      if (!order) throw new NotFoundError('Kitchen order not found.');
      if (req.scopedBranchId && order.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Kitchen order not found in your branch.');
      }

      if (nextStatus === 'PREPARING') {
        if (!['super_admin', 'branch_manager', 'kitchen_manager', 'kitchen'].includes(staff.role)) {
          throw new ForbiddenError('Only kitchen staff can move an order to Preparing.');
        }
        if (order.status !== 'ACCEPTED') {
          throw new ConflictError('Order must be Accepted before moving to Preparing.');
        }
      } else if (nextStatus === 'READY') {
        if (!['super_admin', 'branch_manager', 'kitchen_manager', 'kitchen'].includes(staff.role)) {
          throw new ForbiddenError('Only kitchen staff can mark an order as Ready.');
        }
        if (!['ACCEPTED', 'PREPARING'].includes(order.status)) {
          throw new ConflictError('Order must be Accepted or Preparing before marking Ready.');
        }
      } else if (nextStatus === 'SERVED') {
        if (
          !['super_admin', 'branch_manager', 'kitchen_manager', 'waiter', 'food_and_beverage'].includes(
            staff.role
          )
        ) {
          throw new ForbiddenError('Only waiters or managers can mark an order as Served.');
        }
        if (order.status !== 'READY') {
          throw new ConflictError('Order must be Ready before marking Served.');
        }
      }

      const updated = await prisma.kitchenOrder.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          ...(nextStatus === 'PREPARING' && !order.preparationStartedAt
            ? { preparationStartedAt: new Date() }
            : {}),
          ...(nextStatus === 'READY' && !order.preparationStartedAt
            ? { preparationStartedAt: new Date() }
            : {}),
          ...(nextStatus === 'SERVED' ? { servedById: staff.id } : {}),
        },
      });

      if (nextStatus === 'READY') {
        await createOpsNotification(prisma, {
          branchId: order.branchId,
          targetRoles: ['waiter', 'food_and_beverage'],
          targetUserId: order.createdById,
          module: 'KITCHEN',
          severity: 'INFO',
          title: `Order ${order.orderNumber} is Ready for Pickup`,
          message: `Order ${order.orderNumber} for ${order.roomOrTable} is ready to be served.`,
          entityType: 'KitchenOrder',
          entityId: order.id,
        });
      }

      await recordAuditLog(prisma, {
        branchId: order.branchId,
        module: 'KITCHEN',
        action: `ORDER_${nextStatus}`,
        entityType: 'KitchenOrder',
        entityId: order.id,
        summary: `Updated order ${order.orderNumber} from ${order.status} to ${nextStatus}.`,
        beforeData: { status: order.status },
        afterData: { status: nextStatus },
        staff,
      });

      res.json(successResponse({ ...updated, totalAmount: Number(updated.totalAmount) }));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/kitchen/orders/:id/cancel
 * Controlled cancellation + stock reversal rule:
 * - If preparation has already started (PREPARING / READY / preparationStartedAt set), ingredients are NEVER returned to stock.
 * - If ACCEPTED before preparation started, only authorized managers may trigger stock reversal (once).
 */
kitchenRouter.post(
  '/orders/:id/cancel',
  requireRole(...ORDER_CREATE_ROLES, ...KITCHEN_PROCESS_ROLES, 'store_manager'),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: cancelOrderSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { reason, reverseStock } = req.body as { reason: string; reverseStock: boolean };

      const result = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`kitchen_order:${req.params.id}`}))`;

        const order = await tx.kitchenOrder.findUnique({ where: { id: req.params.id } });
        if (!order) throw new NotFoundError('Kitchen order not found.');
        if (req.scopedBranchId && order.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Kitchen order not found in your branch.');
        }

        if (['SERVED', 'CANCELLED', 'REJECTED'].includes(order.status)) {
          throw new ConflictError(`Order ${order.orderNumber} is already "${order.status}".`);
        }

        const prepAlreadyStarted =
          Boolean(order.preparationStartedAt) ||
          order.status === 'PREPARING' ||
          order.status === 'READY';

        let reversedCount = 0;

        if (reverseStock && order.stockDeducted && !order.stockReversed) {
          if (prepAlreadyStarted) {
            throw new ConflictError(
              'Ingredients cannot be returned to stock after preparation has already started. Cancel without stock reversal and log wastage instead.'
            );
          }

          if (!['super_admin', 'branch_manager', 'store_manager', 'kitchen_manager'].includes(staff.role)) {
            throw new ForbiddenError(
              'Only Store Manager, Kitchen Manager, Branch Manager, or Super Admin can approve stock reversal on a cancelled order.'
            );
          }

          const deductions = await tx.inventoryTransaction.findMany({
            where: {
              kitchenOrderId: order.id,
              transactionType: InventoryTransactionType.KITCHEN_DEDUCTION,
            },
          });

          for (const d of deductions) {
            const inv = await tx.inventoryItem.findUnique({ where: { id: d.itemId } });
            if (!inv) continue;
            const restoreQty = Math.abs(Number(d.quantityChange));
            const previousBalance = Number(inv.currentStock);
            const newBalance = roundQty(previousBalance + restoreQty);

            await tx.inventoryItem.update({
              where: { id: inv.id },
              data: { currentStock: newBalance },
            });

            await tx.inventoryTransaction.create({
              data: {
                branchId: order.branchId,
                itemId: inv.id,
                transactionType: InventoryTransactionType.KITCHEN_REVERSAL,
                quantityChange: restoreQty,
                unit: inv.unit,
                previousBalance,
                newBalance,
                unitCost: Number(inv.unitCost),
                totalCost: roundMoney(restoreQty * Number(inv.unitCost)),
                departmentName: 'Kitchen',
                kitchenOrderId: order.id,
                reason: `Authorized stock reversal for cancelled order ${order.orderNumber}: ${reason.trim()}`,
                performedById: staff.id,
                approvedById: staff.id,
              },
            });
            reversedCount += 1;
          }
        }

        const updated = await tx.kitchenOrder.update({
          where: { id: order.id },
          data: {
            status: KitchenOrderStatus.CANCELLED,
            cancellationReason: reason.trim(),
            ...(reversedCount > 0 ? { stockReversed: true, stockReversedAt: new Date() } : {}),
          },
        });

        await recordAuditLog(tx, {
          branchId: order.branchId,
          module: 'KITCHEN',
          action: 'ORDER_CANCELLED',
          entityType: 'KitchenOrder',
          entityId: order.id,
          summary: `Cancelled order ${order.orderNumber} (previous: ${order.status}, stockReversed: ${reversedCount > 0}). Reason: ${reason.trim()}`,
          beforeData: { status: order.status },
          afterData: { status: 'CANCELLED', stockReversed: reversedCount > 0, reversedCount },
          staff,
        });

        return { order: updated, reversedCount };
      });

      res.json(
        successResponse({
          order: { ...result.order, totalAmount: Number(result.order.totalAmount) },
          reversedCount: result.reversedCount,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/kitchen/wastage
 * Records food wastage separately from normal kitchen consumption.
 */
kitchenRouter.post(
  '/wastage',
  requireRole(...KITCHEN_PROCESS_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: recordWastageSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;
      const {
        menuItemId,
        inventoryItemId,
        itemName,
        quantity,
        unit,
        estimatedCost,
        reason,
        deductFromStore,
      } = req.body;

      const created = await prisma.$transaction(async (tx) => {
        let resolvedCost = estimatedCost;

        if (deductFromStore && inventoryItemId) {
          const inv = await tx.inventoryItem.findUnique({ where: { id: inventoryItemId } });
          if (!inv || inv.branchId !== branchId) {
            throw new BadRequestError('Selected store ingredient does not belong to this branch.');
          }
          const convertedQty = convertQuantity(quantity, unit, inv.unit);
          const previousBalance = Number(inv.currentStock);
          const newBalance = roundQty(previousBalance - convertedQty);
          if (newBalance < 0) {
            throw new ConflictError(
              `Cannot deduct wastage: only ${previousBalance} ${inv.unit} of "${inv.name}" in store.`
            );
          }

          resolvedCost = resolvedCost > 0 ? resolvedCost : roundMoney(convertedQty * Number(inv.unitCost));

          await tx.inventoryItem.update({
            where: { id: inv.id },
            data: { currentStock: newBalance },
          });

          await tx.inventoryTransaction.create({
            data: {
              branchId,
              itemId: inv.id,
              transactionType: InventoryTransactionType.WASTAGE,
              quantityChange: -convertedQty,
              unit: inv.unit,
              previousBalance,
              newBalance,
              unitCost: Number(inv.unitCost),
              totalCost: resolvedCost,
              departmentName: 'Kitchen',
              reason: `Kitchen food wastage: ${reason.trim()}`,
              performedById: staff.id,
            },
          });
        }

        const log = await tx.foodWastageLog.create({
          data: {
            branchId,
            menuItemId: menuItemId || null,
            inventoryItemId: inventoryItemId || null,
            itemName: itemName.trim(),
            quantity,
            unit: unit.trim(),
            estimatedCost: resolvedCost,
            reason: reason.trim(),
            deductFromStore: Boolean(deductFromStore && inventoryItemId),
            recordedById: staff.id,
          },
        });

        await recordAuditLog(tx, {
          branchId,
          module: 'KITCHEN',
          action: 'WASTAGE_RECORDED',
          entityType: 'FoodWastageLog',
          entityId: log.id,
          summary: `Recorded food wastage: ${quantity} ${unit} of "${itemName.trim()}" (${reason.trim()}).`,
          afterData: { itemName, quantity, unit, estimatedCost: resolvedCost },
          staff,
        });

        return log;
      });

      res.status(201).json(
        successResponse({
          ...created,
          quantity: Number(created.quantity),
          estimatedCost: Number(created.estimatedCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
