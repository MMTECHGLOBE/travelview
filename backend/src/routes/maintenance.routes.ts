import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import {
  InventoryTransactionType,
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceStatus,
  RoomStatus,
} from '@prisma/client';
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
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';

export const maintenanceRouter = Router();

maintenanceRouter.use(authenticateJwt, attachStaffProfile, requireStaff);

const idParamSchema = z.object({ id: uuidSchema });

const MAINT_READ_ROLES = [
  'super_admin',
  'corporate_viewer',
  'branch_manager',
  'maintenance_supervisor',
  'maintenance_technician',
  'maintenance',
  'accounts',
] as const;

const MAINT_CREATE_ROLES = [
  'super_admin',
  'branch_manager',
  'maintenance_supervisor',
  'front_desk',
  'housekeeping',
] as const;

const MAINT_ASSIGN_ROLES = [
  'super_admin',
  'branch_manager',
  'maintenance_supervisor',
] as const;

const MAINT_WORK_ROLES = [
  'super_admin',
  'branch_manager',
  'maintenance_supervisor',
  'maintenance_technician',
  'maintenance',
] as const;

const MAINT_VERIFY_ROLES = [
  'super_admin',
  'branch_manager',
  'maintenance_supervisor',
] as const;

const createRequestSchema = z.object({
  branchId: uuidSchema.optional(),
  roomId: uuidSchema.optional().nullable(),
  facilityArea: z.string().max(150).optional().nullable(),
  category: z.nativeEnum(MaintenanceCategory).default(MaintenanceCategory.OTHER),
  title: z.string().min(3).max(200),
  description: z.string().min(3).max(1500),
  priority: z.nativeEnum(MaintenancePriority).default(MaintenancePriority.MEDIUM),
  dueDate: z.string().optional().nullable(),
  beforePhotos: z.array(z.string()).max(6).default([]),
});

const assignRequestSchema = z.object({
  assignedToId: uuidSchema,
  priority: z.nativeEnum(MaintenancePriority).optional(),
  dueDate: z.string().optional().nullable(),
});

const addMaterialSchema = z.object({
  inventoryItemId: uuidSchema.optional().nullable(),
  itemName: z.string().min(2).max(160).optional(),
  quantity: z.coerce.number().positive(),
  unit: z.string().min(1).max(30),
  unitCost: z.coerce.number().min(0).default(0),
  deductFromStore: z.boolean().default(true),
});

const completeRequestSchema = z.object({
  workPerformed: z.string().min(4, 'Please describe the repair work done').max(2000),
  laborCost: z.coerce.number().min(0).default(0),
  beforePhotos: z.array(z.string()).max(6).optional(),
  afterPhotos: z.array(z.string()).max(6).optional(),
});

const verifyRequestSchema = z.object({
  approved: z.boolean().default(true),
  restoreRoomAvailable: z.boolean().default(true),
  note: z.string().max(500).optional(),
});

export function generateMaintenanceNumber(branchSlug: string): string {
  const prefix = branchSlug.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'TVH';
  const yr = new Date().getUTCFullYear();
  const rnd = crypto.randomInt(1000, 9999);
  return `MNT-${prefix}-${yr}-${rnd}`;
}

function resolveBranchId(req: Request): string {
  const branchId =
    req.scopedBranchId || (typeof req.body?.branchId === 'string' ? req.body.branchId : undefined);
  if (!branchId) {
    throw new BadRequestError('Please select a branch for this maintenance request.');
  }
  return branchId;
}

/**
 * GET /api/ops/maintenance/overview
 */
maintenanceRouter.get(
  '/overview',
  requireRole(...MAINT_READ_ROLES),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};

      const [requests, rooms, technicians, storeItems] = await Promise.all([
        prisma.maintenanceRequest.findMany({
          where: {
            ...branchFilter,
            // Technicians see tasks assigned to them or unassigned pending tasks in their branch
            ...(staff.role === 'maintenance_technician' || staff.role === 'maintenance'
              ? { OR: [{ assignedToId: staff.id }, { status: 'PENDING' }] }
              : {}),
          },
          include: {
            branch: { select: { id: true, name: true } },
            room: {
              select: {
                id: true,
                roomNumber: true,
                floor: true,
                status: true,
                category: { select: { name: true } },
              },
            },
            reportedBy: { select: { id: true, fullName: true, role: true } },
            assignedTo: { select: { id: true, fullName: true, role: true } },
            verifiedBy: { select: { id: true, fullName: true } },
            materialsUsed: {
              include: {
                inventoryItem: { select: { id: true, name: true, unit: true } },
                recordedBy: { select: { id: true, fullName: true } },
              },
              orderBy: { createdAt: 'desc' },
            },
          },
          orderBy: [{ createdAt: 'desc' }],
          take: 120,
        }),
        prisma.room.findMany({
          where: branchFilter,
          select: {
            id: true,
            branchId: true,
            roomNumber: true,
            floor: true,
            status: true,
            category: { select: { name: true } },
          },
          orderBy: { roomNumber: 'asc' },
        }),
        prisma.staffProfile.findMany({
          where: {
            ...branchFilter,
            isActive: true,
            role: { in: ['maintenance_technician', 'maintenance', 'maintenance_supervisor'] },
          },
          select: { id: true, fullName: true, role: true, branchId: true, phone: true },
          orderBy: { fullName: 'asc' },
        }),
        prisma.inventoryItem.findMany({
          where: { ...branchFilter, isActive: true },
          select: { id: true, branchId: true, name: true, unit: true, currentStock: true, unitCost: true },
          orderBy: { name: 'asc' },
        }),
      ]);

      const completedWithTimes = requests.filter((r) => r.completedAt);
      const avgCompletionHours =
        completedWithTimes.length > 0
          ? Math.round(
              (completedWithTimes.reduce(
                (sum, r) =>
                  sum + (r.completedAt!.getTime() - r.createdAt.getTime()) / 3_600_000,
                0
              ) /
                completedWithTimes.length) *
                10
            ) / 10
          : 0;

      const totalRepairCost = roundMoney(
        requests.reduce((sum, r) => sum + Number(r.totalCost), 0)
      );

      res.json(
        successResponse({
          summary: {
            pendingCount: requests.filter((r) => r.status === 'PENDING').length,
            assignedCount: requests.filter((r) => r.status === 'ASSIGNED').length,
            inProgressCount: requests.filter((r) => r.status === 'IN_PROGRESS').length,
            completedCount: requests.filter((r) => r.status === 'COMPLETED').length,
            verifiedCount: requests.filter((r) => r.status === 'VERIFIED').length,
            emergencyCount: requests.filter(
              (r) => r.priority === 'EMERGENCY' && !['VERIFIED', 'REJECTED'].includes(r.status)
            ).length,
            totalRepairCost,
            avgCompletionHours,
          },
          requests: requests.map((r) => ({
            ...r,
            laborCost: Number(r.laborCost),
            materialsCost: Number(r.materialsCost),
            totalCost: Number(r.totalCost),
            materialsUsed: r.materialsUsed.map((m) => ({
              ...m,
              quantity: Number(m.quantity),
              unitCost: Number(m.unitCost),
              totalCost: Number(m.totalCost),
            })),
          })),
          rooms,
          technicians,
          storeItems: storeItems.map((s) => ({
            ...s,
            currentStock: Number(s.currentStock),
            unitCost: Number(s.unitCost),
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/maintenance/requests
 * Creates a room or non-room facility maintenance request.
 * If linked to an unoccupied room, automatically places the room into MAINTENANCE status.
 */
maintenanceRouter.post(
  '/requests',
  requireRole(...MAINT_CREATE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;
      const { roomId, facilityArea, category, title, description, priority, dueDate, beforePhotos } =
        req.body;

      const branch = await prisma.branch.findUnique({ where: { id: branchId } });
      if (!branch) throw new NotFoundError('Branch not found.');

      const created = await prisma.$transaction(async (tx) => {
        let roomLabel = facilityArea?.trim() || 'General Facility';

        if (roomId) {
          const room = await tx.room.findUnique({ where: { id: roomId } });
          if (!room || room.branchId !== branchId) {
            throw new BadRequestError('Selected room does not belong to this branch.');
          }
          if (room.status === RoomStatus.OCCUPIED) {
            throw new ConflictError(
              `Room ${room.roomNumber} currently has a checked-in guest. Check out the guest before placing it under maintenance.`
            );
          }
          roomLabel = `Room ${room.roomNumber}`;
          await tx.room.update({
            where: { id: room.id },
            data: {
              status: RoomStatus.MAINTENANCE,
              maintenanceReason: title.trim(),
            },
          });
        }

        const reqNum = generateMaintenanceNumber(branch.slug);
        const request = await tx.maintenanceRequest.create({
          data: {
            requestNumber: reqNum,
            branchId,
            roomId: roomId || null,
            facilityArea: roomId ? null : facilityArea?.trim() || 'General Facility',
            category,
            title: title.trim(),
            description: description.trim(),
            priority,
            status: MaintenanceStatus.PENDING,
            dueDate: dueDate ? new Date(dueDate) : null,
            reportedById: staff.id,
            beforePhotos: beforePhotos ?? [],
          },
          include: { room: { select: { id: true, roomNumber: true } } },
        });

        await createOpsNotification(tx, {
          branchId,
          targetRoles: [
            'super_admin',
            'branch_manager',
            'maintenance_supervisor',
            'maintenance_technician',
            'maintenance',
          ],
          module: 'MAINTENANCE',
          severity: priority === 'EMERGENCY' ? 'ALERT' : 'WARNING',
          title: `New Maintenance Request (${reqNum})`,
          message: `${roomLabel}: ${title.trim()} (Priority: ${priority}). Reported by ${staff.fullName}.`,
          entityType: 'MaintenanceRequest',
          entityId: request.id,
        });

        await recordAuditLog(tx, {
          branchId,
          module: 'MAINTENANCE',
          action: 'REQUEST_CREATED',
          entityType: 'MaintenanceRequest',
          entityId: request.id,
          summary: `Created maintenance request ${reqNum} for ${roomLabel}: ${title.trim()}.`,
          afterData: { requestNumber: reqNum, roomId: roomId || null, category, priority },
          staff,
        });

        return request;
      });

      res.status(201).json(
        successResponse({
          ...created,
          laborCost: Number(created.laborCost),
          materialsCost: Number(created.materialsCost),
          totalCost: Number(created.totalCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/maintenance/requests/:id/assign
 */
maintenanceRouter.post(
  '/requests/:id/assign',
  requireRole(...MAINT_ASSIGN_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: assignRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const existing = await prisma.maintenanceRequest.findUnique({ where: { id: req.params.id } });
      if (!existing) throw new NotFoundError('Maintenance request not found.');
      if (req.scopedBranchId && existing.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Maintenance request not found in your branch.');
      }

      const tech = await prisma.staffProfile.findUnique({ where: { id: req.body.assignedToId } });
      if (!tech || !tech.isActive) {
        throw new BadRequestError('Selected technician was not found or is inactive.');
      }
      if (tech.branchId && tech.branchId !== existing.branchId) {
        throw new BadRequestError('Technician must belong to the same branch.');
      }

      const updated = await prisma.maintenanceRequest.update({
        where: { id: existing.id },
        data: {
          assignedToId: tech.id,
          assignedById: staff.id,
          status: MaintenanceStatus.ASSIGNED,
          ...(req.body.priority ? { priority: req.body.priority } : {}),
          ...(req.body.dueDate !== undefined
            ? { dueDate: req.body.dueDate ? new Date(req.body.dueDate) : null }
            : {}),
        },
      });

      await createOpsNotification(prisma, {
        branchId: existing.branchId,
        targetRoles: ['maintenance_technician', 'maintenance', 'maintenance_supervisor'],
        targetUserId: tech.id,
        module: 'MAINTENANCE',
        severity: updated.priority === 'EMERGENCY' ? 'ALERT' : 'INFO',
        title: `Task Assigned: ${existing.requestNumber}`,
        message: `${staff.fullName} assigned "${existing.title}" to ${tech.fullName}.`,
        entityType: 'MaintenanceRequest',
        entityId: existing.id,
      });

      await recordAuditLog(prisma, {
        branchId: existing.branchId,
        module: 'MAINTENANCE',
        action: 'TASK_ASSIGNED',
        entityType: 'MaintenanceRequest',
        entityId: existing.id,
        summary: `Assigned ${existing.requestNumber} to ${tech.fullName}.`,
        afterData: { assignedToId: tech.id, status: 'ASSIGNED' },
        staff,
      });

      res.json(successResponse(updated));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/maintenance/requests/:id/accept
 * Technician accepts task -> status changes to IN_PROGRESS.
 */
maintenanceRouter.post(
  '/requests/:id/accept',
  requireRole(...MAINT_WORK_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const existing = await prisma.maintenanceRequest.findUnique({ where: { id: req.params.id } });
      if (!existing) throw new NotFoundError('Maintenance request not found.');
      if (req.scopedBranchId && existing.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Maintenance request not found in your branch.');
      }
      if (!['PENDING', 'ASSIGNED'].includes(existing.status)) {
        throw new ConflictError(`Request is already "${existing.status}".`);
      }

      const updated = await prisma.maintenanceRequest.update({
        where: { id: existing.id },
        data: {
          status: MaintenanceStatus.IN_PROGRESS,
          assignedToId: existing.assignedToId || staff.id,
          acceptedAt: new Date(),
          startedAt: new Date(),
        },
      });

      await recordAuditLog(prisma, {
        branchId: existing.branchId,
        module: 'MAINTENANCE',
        action: 'TASK_IN_PROGRESS',
        entityType: 'MaintenanceRequest',
        entityId: existing.id,
        summary: `${staff.fullName} accepted and started work on ${existing.requestNumber}.`,
        staff,
      });

      res.json(successResponse(updated));
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/maintenance/requests/:id/materials
 * Records spare parts/materials used and atomically deducts from the branch's store inventory.
 */
maintenanceRouter.post(
  '/requests/:id/materials',
  requireRole(...MAINT_WORK_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: addMaterialSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { inventoryItemId, itemName, quantity, unit, unitCost, deductFromStore } = req.body;

      const result = await prisma.$transaction(async (tx) => {
        const request = await tx.maintenanceRequest.findUnique({ where: { id: req.params.id } });
        if (!request) throw new NotFoundError('Maintenance request not found.');
        if (req.scopedBranchId && request.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Maintenance request not found in your branch.');
        }

        let resolvedName = itemName?.trim() || '';
        let resolvedUnitCost = unitCost;
        let resolvedQty = quantity;
        let resolvedUnit = unit.trim();
        let deducted = false;

        if (inventoryItemId && deductFromStore) {
          const inv = await tx.inventoryItem.findUnique({ where: { id: inventoryItemId } });
          if (!inv || inv.branchId !== request.branchId) {
            throw new BadRequestError('Selected store material does not belong to this branch.');
          }
          const convertedQty = convertQuantity(quantity, unit, inv.unit);
          const previousBalance = Number(inv.currentStock);
          const newBalance = roundQty(previousBalance - convertedQty);

          if (newBalance < 0) {
            throw new ConflictError(
              `Not enough "${inv.name}" in store. Available: ${previousBalance} ${inv.unit}, needed: ${convertedQty} ${inv.unit}.`
            );
          }

          resolvedName = inv.name;
          resolvedUnitCost = resolvedUnitCost > 0 ? resolvedUnitCost : Number(inv.unitCost);
          resolvedQty = convertedQty;
          resolvedUnit = inv.unit;
          deducted = true;

          await tx.inventoryItem.update({
            where: { id: inv.id },
            data: { currentStock: newBalance },
          });

          await tx.inventoryTransaction.create({
            data: {
              branchId: request.branchId,
              itemId: inv.id,
              transactionType: InventoryTransactionType.MAINTENANCE_ISSUE,
              quantityChange: -convertedQty,
              unit: inv.unit,
              previousBalance,
              newBalance,
              unitCost: resolvedUnitCost,
              totalCost: roundMoney(convertedQty * resolvedUnitCost),
              departmentName: 'Maintenance',
              maintenanceRequestId: request.id,
              reason: `Materials used for maintenance ${request.requestNumber}: ${request.title}`,
              performedById: staff.id,
            },
          });

          if (newBalance <= Number(inv.minStockLevel)) {
            await createOpsNotification(tx, {
              branchId: request.branchId,
              targetRoles: ['super_admin', 'branch_manager', 'store_manager', 'procurement'],
              module: 'STORE',
              severity: 'WARNING',
              title: `Low Stock Alert: ${inv.name}`,
              message: `${inv.name} reached ${newBalance} ${inv.unit} after maintenance request ${request.requestNumber}.`,
              entityType: 'InventoryItem',
              entityId: inv.id,
            });
          }
        } else if (!resolvedName) {
          throw new BadRequestError('Please provide a material name or pick an item from store.');
        }

        const totalCost = roundMoney(resolvedQty * resolvedUnitCost);
        const mat = await tx.maintenanceMaterial.create({
          data: {
            maintenanceRequestId: request.id,
            inventoryItemId: inventoryItemId || null,
            itemName: resolvedName,
            quantity: resolvedQty,
            unit: resolvedUnit,
            unitCost: resolvedUnitCost,
            totalCost,
            deductedFromStore: deducted,
            recordedById: staff.id,
          },
        });

        const nextMaterialsCost = roundMoney(Number(request.materialsCost) + totalCost);
        const nextTotalCost = roundMoney(Number(request.laborCost) + nextMaterialsCost);

        await tx.maintenanceRequest.update({
          where: { id: request.id },
          data: {
            materialsCost: nextMaterialsCost,
            totalCost: nextTotalCost,
          },
        });

        await recordAuditLog(tx, {
          branchId: request.branchId,
          module: 'MAINTENANCE',
          action: 'MATERIAL_RECORDED',
          entityType: 'MaintenanceRequest',
          entityId: request.id,
          summary: `Recorded ${resolvedQty} ${resolvedUnit} of "${resolvedName}" for ${request.requestNumber} (deductedFromStore: ${deducted}).`,
          afterData: { itemName: resolvedName, quantity: resolvedQty, unit: resolvedUnit, totalCost },
          staff,
        });

        return mat;
      });

      res.status(201).json(
        successResponse({
          ...result,
          quantity: Number(result.quantity),
          unitCost: Number(result.unitCost),
          totalCost: Number(result.totalCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/maintenance/requests/:id/complete
 * Technician marks repair completed -> notifies Branch Manager & Maintenance Supervisor for verification.
 */
maintenanceRouter.post(
  '/requests/:id/complete',
  requireRole(...MAINT_WORK_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: completeRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const existing = await prisma.maintenanceRequest.findUnique({
        where: { id: req.params.id },
        include: { room: { select: { roomNumber: true } } },
      });
      if (!existing) throw new NotFoundError('Maintenance request not found.');
      if (req.scopedBranchId && existing.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Maintenance request not found in your branch.');
      }
      if (existing.status === 'VERIFIED') {
        throw new ConflictError('This maintenance request is already verified.');
      }

      const laborCost = Number(req.body.laborCost ?? existing.laborCost);
      const totalCost = roundMoney(laborCost + Number(existing.materialsCost));

      const updated = await prisma.maintenanceRequest.update({
        where: { id: existing.id },
        data: {
          status: MaintenanceStatus.COMPLETED,
          workPerformed: req.body.workPerformed.trim(),
          laborCost,
          totalCost,
          completedAt: new Date(),
          ...(req.body.beforePhotos ? { beforePhotos: req.body.beforePhotos } : {}),
          ...(req.body.afterPhotos ? { afterPhotos: req.body.afterPhotos } : {}),
        },
      });

      await createOpsNotification(prisma, {
        branchId: existing.branchId,
        targetRoles: ['super_admin', 'branch_manager', 'maintenance_supervisor'],
        module: 'MAINTENANCE',
        severity: 'INFO',
        title: `Repair Completed — Awaiting Verification (${existing.requestNumber})`,
        message: `${staff.fullName} completed "${existing.title}"${
          existing.room ? ` (Room ${existing.room.roomNumber})` : ''
        }. Please inspect and approve to release the room.`,
        entityType: 'MaintenanceRequest',
        entityId: existing.id,
      });

      await recordAuditLog(prisma, {
        branchId: existing.branchId,
        module: 'MAINTENANCE',
        action: 'TASK_COMPLETED',
        entityType: 'MaintenanceRequest',
        entityId: existing.id,
        summary: `Marked ${existing.requestNumber} as Completed (Total cost: NGN ${totalCost}).`,
        afterData: { status: 'COMPLETED', laborCost, totalCost },
        staff,
      });

      res.json(
        successResponse({
          ...updated,
          laborCost: Number(updated.laborCost),
          materialsCost: Number(updated.materialsCost),
          totalCost: Number(updated.totalCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/maintenance/requests/:id/verify
 * Authorized Branch Manager / Maintenance Supervisor / Super Admin verifies completed repair.
 * Only after verification can the room return to AVAILABLE.
 */
maintenanceRouter.post(
  '/requests/:id/verify',
  requireRole(...MAINT_VERIFY_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: verifyRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { approved, restoreRoomAvailable, note } = req.body;

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.maintenanceRequest.findUnique({
          where: { id: req.params.id },
          include: { room: true },
        });
        if (!existing) throw new NotFoundError('Maintenance request not found.');
        if (req.scopedBranchId && existing.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Maintenance request not found in your branch.');
        }
        if (existing.status !== 'COMPLETED') {
          throw new ConflictError('Only completed repairs can be verified.');
        }

        if (!approved) {
          const reopened = await tx.maintenanceRequest.update({
            where: { id: existing.id },
            data: {
              status: MaintenanceStatus.IN_PROGRESS,
              workPerformed: note
                ? `${existing.workPerformed || ''}\n[Verification returned by ${staff.fullName}: ${note.trim()}]`.trim()
                : existing.workPerformed,
            },
          });

          await recordAuditLog(tx, {
            branchId: existing.branchId,
            module: 'MAINTENANCE',
            action: 'VERIFICATION_RETURNED',
            entityType: 'MaintenanceRequest',
            entityId: existing.id,
            summary: `Returned ${existing.requestNumber} to In Progress: ${note || 'Needs rework'}.`,
            staff,
          });
          return reopened;
        }

        const verified = await tx.maintenanceRequest.update({
          where: { id: existing.id },
          data: {
            status: MaintenanceStatus.VERIFIED,
            verifiedById: staff.id,
            verifiedAt: new Date(),
          },
        });

        // Restore room to AVAILABLE only if no other open maintenance requests exist on the room
        if (existing.roomId && restoreRoomAvailable) {
          const otherOpen = await tx.maintenanceRequest.count({
            where: {
              roomId: existing.roomId,
              id: { not: existing.id },
              status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED'] },
            },
          });
          if (otherOpen === 0) {
            await tx.room.update({
              where: { id: existing.roomId },
              data: { status: RoomStatus.AVAILABLE, maintenanceReason: null },
            });
          }
        }

        await recordAuditLog(tx, {
          branchId: existing.branchId,
          module: 'MAINTENANCE',
          action: 'TASK_VERIFIED',
          entityType: 'MaintenanceRequest',
          entityId: existing.id,
          summary: `Verified repair ${existing.requestNumber}${
            existing.room ? ` and restored Room ${existing.room.roomNumber} to Available` : ''
          }.`,
          afterData: { status: 'VERIFIED', restoreRoomAvailable },
          staff,
        });

        return verified;
      });

      res.json(
        successResponse({
          ...updated,
          laborCost: Number(updated.laborCost),
          materialsCost: Number(updated.materialsCost),
          totalCost: Number(updated.totalCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
