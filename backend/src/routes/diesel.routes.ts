import { Router, Request, Response, NextFunction } from 'express';
import { DieselTransactionType } from '@prisma/client';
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
import { roundMoney } from '../services/unit-conversion';
import { successResponse } from '../utils/api-response';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';

export const dieselRouter = Router();

dieselRouter.use(authenticateJwt, attachStaffProfile, requireStaff);

const idParamSchema = z.object({ id: uuidSchema });

const DIESEL_READ_ROLES = [
  'super_admin',
  'corporate_viewer',
  'branch_manager',
  'utilities_manager',
  'accounts',
  'maintenance_supervisor',
] as const;

const DIESEL_WRITE_ROLES = [
  'super_admin',
  'branch_manager',
  'utilities_manager',
] as const;

const createTankSchema = z.object({
  branchId: uuidSchema.optional(),
  name: z.string().min(2).max(120),
  capacityLitres: z.coerce.number().positive(),
  openingBalanceLitres: z.coerce.number().min(0).default(0),
  lowLevelThresholdLitres: z.coerce.number().min(0).default(500),
  sensorDeviceId: z.string().max(120).optional().nullable(),
});

const updateTankSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  capacityLitres: z.coerce.number().positive().optional(),
  lowLevelThresholdLitres: z.coerce.number().min(0).optional(),
  sensorDeviceId: z.string().max(120).optional().nullable(),
});

const createGeneratorSchema = z.object({
  branchId: uuidSchema.optional(),
  name: z.string().min(2).max(120),
  ratedCapacityKva: z.coerce.number().int().positive().optional().nullable(),
  expectedLitresPerHour: z.coerce.number().positive().optional().nullable(),
  currentMeterHours: z.coerce.number().min(0).default(0),
});

const purchaseSchema = z.object({
  branchId: uuidSchema.optional(),
  tankId: uuidSchema,
  quantityLitres: z.coerce.number().positive('Quantity must be greater than zero'),
  pricePerLitre: z.coerce.number().min(0),
  supplierName: z.string().min(2).max(160),
  invoiceNumber: z.string().max(80).optional().nullable(),
  recordedAt: z.string().optional(),
  notes: z.string().max(500).optional().nullable(),
});

const consumptionSchema = z.object({
  branchId: uuidSchema.optional(),
  tankId: uuidSchema,
  generatorId: uuidSchema.optional().nullable(),
  quantityLitres: z.coerce.number().positive('Quantity must be greater than zero'),
  runningHours: z.coerce.number().min(0).optional().nullable(),
  meterReadingBefore: z.coerce.number().min(0).optional().nullable(),
  meterReadingAfter: z.coerce.number().min(0).optional().nullable(),
  recordedAt: z.string().optional(),
  notes: z.string().max(500).optional().nullable(),
});

const dipReadingSchema = z.object({
  branchId: uuidSchema.optional(),
  tankId: uuidSchema,
  measuredLitres: z.coerce.number().min(0),
  notes: z.string().max(500).optional().nullable(),
});

function roundLitres(v: number): number {
  return Math.round(v * 100) / 100;
}

function resolveBranchId(req: Request): string {
  const branchId =
    req.scopedBranchId || (typeof req.body?.branchId === 'string' ? req.body.branchId : undefined);
  if (!branchId) throw new BadRequestError('Please select a branch for this diesel record.');
  return branchId;
}

/**
 * GET /api/ops/diesel/overview
 */
dieselRouter.get(
  '/overview',
  requireRole(...DIESEL_READ_ROLES),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const period = typeof req.query.period === 'string' ? req.query.period : 'all';

      let dateFrom: Date | undefined;
      const now = new Date();
      if (period === 'daily') {
        dateFrom = new Date(now.getTime() - 24 * 3_600_000);
      } else if (period === 'weekly') {
        dateFrom = new Date(now.getTime() - 7 * 86_400_000);
      } else if (period === 'monthly') {
        dateFrom = new Date(now.getTime() - 30 * 86_400_000);
      }

      const [tanks, generators, transactions] = await Promise.all([
        prisma.dieselTank.findMany({
          where: { ...branchFilter, isActive: true },
          include: { branch: { select: { id: true, name: true } } },
          orderBy: { name: 'asc' },
        }),
        prisma.dieselGenerator.findMany({
          where: { ...branchFilter, isActive: true },
          include: { branch: { select: { id: true, name: true } } },
          orderBy: { name: 'asc' },
        }),
        prisma.dieselTransaction.findMany({
          where: {
            ...branchFilter,
            ...(dateFrom ? { recordedAt: { gte: dateFrom } } : {}),
          },
          include: {
            branch: { select: { id: true, name: true } },
            tank: { select: { id: true, name: true } },
            generator: { select: { id: true, name: true } },
            recordedBy: { select: { id: true, fullName: true } },
          },
          orderBy: { recordedAt: 'desc' },
          take: 150,
        }),
      ]);

      const totalBalanceLitres = roundLitres(
        tanks.reduce((sum, t) => sum + Number(t.currentBalanceLitres), 0)
      );
      const totalCapacityLitres = roundLitres(
        tanks.reduce((sum, t) => sum + Number(t.capacityLitres), 0)
      );
      const totalPurchasedLitres = roundLitres(
        transactions
          .filter((t) => t.transactionType === 'PURCHASE')
          .reduce((sum, t) => sum + Number(t.quantityLitres), 0)
      );
      const totalConsumedLitres = roundLitres(
        transactions
          .filter((t) => t.transactionType === 'CONSUMPTION')
          .reduce((sum, t) => sum + Number(t.quantityLitres), 0)
      );
      const totalPurchaseSpend = roundMoney(
        transactions
          .filter((t) => t.transactionType === 'PURCHASE')
          .reduce((sum, t) => sum + Number(t.totalCost), 0)
      );
      const totalRunningHours = roundLitres(
        transactions
          .filter((t) => t.transactionType === 'CONSUMPTION')
          .reduce((sum, t) => sum + Number(t.runningHours ?? 0), 0)
      );
      const abnormalCount = transactions.filter((t) => t.isAbnormal).length;
      const lowTanksCount = tanks.filter(
        (t) => Number(t.currentBalanceLitres) <= Number(t.lowLevelThresholdLitres)
      ).length;

      res.json(
        successResponse({
          summary: {
            totalBalanceLitres,
            totalCapacityLitres,
            totalPurchasedLitres,
            totalConsumedLitres,
            totalPurchaseSpend,
            totalRunningHours,
            abnormalCount,
            lowTanksCount,
          },
          tanks: tanks.map((t) => ({
            ...t,
            capacityLitres: Number(t.capacityLitres),
            currentBalanceLitres: Number(t.currentBalanceLitres),
            lowLevelThresholdLitres: Number(t.lowLevelThresholdLitres),
            isLowLevel: Number(t.currentBalanceLitres) <= Number(t.lowLevelThresholdLitres),
          })),
          generators: generators.map((g) => ({
            ...g,
            expectedLitresPerHour: g.expectedLitresPerHour ? Number(g.expectedLitresPerHour) : null,
            currentMeterHours: Number(g.currentMeterHours),
          })),
          transactions: transactions.map((tx) => ({
            ...tx,
            openingBalance: Number(tx.openingBalance),
            quantityLitres: Number(tx.quantityLitres),
            closingBalance: Number(tx.closingBalance),
            pricePerLitre: tx.pricePerLitre ? Number(tx.pricePerLitre) : null,
            totalCost: Number(tx.totalCost),
            runningHours: tx.runningHours ? Number(tx.runningHours) : null,
            meterReadingBefore: tx.meterReadingBefore ? Number(tx.meterReadingBefore) : null,
            meterReadingAfter: tx.meterReadingAfter ? Number(tx.meterReadingAfter) : null,
          })),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/diesel/tanks
 */
dieselRouter.post(
  '/tanks',
  requireRole(...DIESEL_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createTankSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;
      const { name, capacityLitres, openingBalanceLitres, lowLevelThresholdLitres, sensorDeviceId } =
        req.body;

      if (openingBalanceLitres > capacityLitres) {
        throw new BadRequestError('Opening balance cannot exceed tank capacity.');
      }

      const tank = await prisma.$transaction(async (tx) => {
        const created = await tx.dieselTank.create({
          data: {
            branchId,
            name: name.trim(),
            capacityLitres,
            currentBalanceLitres: openingBalanceLitres,
            lowLevelThresholdLitres,
            sensorDeviceId: sensorDeviceId?.trim() || null,
          },
        });

        await recordAuditLog(tx, {
          branchId,
          module: 'DIESEL',
          action: 'TANK_CREATED',
          entityType: 'DieselTank',
          entityId: created.id,
          summary: `Created diesel tank "${created.name}" (${capacityLitres}L capacity, ${openingBalanceLitres}L opening).`,
          afterData: { name: created.name, capacityLitres, openingBalanceLitres },
          staff,
        });

        return created;
      });

      res.status(201).json(
        successResponse({
          ...tank,
          capacityLitres: Number(tank.capacityLitres),
          currentBalanceLitres: Number(tank.currentBalanceLitres),
          lowLevelThresholdLitres: Number(tank.lowLevelThresholdLitres),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/ops/diesel/tanks/:id
 */
dieselRouter.patch(
  '/tanks/:id',
  requireRole(...DIESEL_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: updateTankSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.dieselTank.findUnique({ where: { id: req.params.id } });
      if (!existing) throw new NotFoundError('Diesel tank not found.');
      if (req.scopedBranchId && existing.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Diesel tank not found in your branch.');
      }

      const updated = await prisma.dieselTank.update({
        where: { id: existing.id },
        data: {
          ...(req.body.name !== undefined ? { name: req.body.name.trim() } : {}),
          ...(req.body.capacityLitres !== undefined ? { capacityLitres: req.body.capacityLitres } : {}),
          ...(req.body.lowLevelThresholdLitres !== undefined
            ? { lowLevelThresholdLitres: req.body.lowLevelThresholdLitres }
            : {}),
          ...(req.body.sensorDeviceId !== undefined
            ? { sensorDeviceId: req.body.sensorDeviceId?.trim() || null }
            : {}),
        },
      });

      res.json(
        successResponse({
          ...updated,
          capacityLitres: Number(updated.capacityLitres),
          currentBalanceLitres: Number(updated.currentBalanceLitres),
          lowLevelThresholdLitres: Number(updated.lowLevelThresholdLitres),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/diesel/generators
 */
dieselRouter.post(
  '/generators',
  requireRole(...DIESEL_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createGeneratorSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;

      const gen = await prisma.dieselGenerator.create({
        data: {
          branchId,
          name: req.body.name.trim(),
          ratedCapacityKva: req.body.ratedCapacityKva ?? null,
          expectedLitresPerHour: req.body.expectedLitresPerHour ?? null,
          currentMeterHours: req.body.currentMeterHours ?? 0,
        },
      });

      await recordAuditLog(prisma, {
        branchId,
        module: 'DIESEL',
        action: 'GENERATOR_CREATED',
        entityType: 'DieselGenerator',
        entityId: gen.id,
        summary: `Registered generator "${gen.name}" (${gen.ratedCapacityKva ?? '-'} kVA).`,
        staff,
      });

      res.status(201).json(
        successResponse({
          ...gen,
          expectedLitresPerHour: gen.expectedLitresPerHour ? Number(gen.expectedLitresPerHour) : null,
          currentMeterHours: Number(gen.currentMeterHours),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/diesel/purchase
 * Atomic purchase: Opening Balance + Purchased Litres = Closing Balance.
 */
dieselRouter.post(
  '/purchase',
  requireRole(...DIESEL_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: purchaseSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { tankId, quantityLitres, pricePerLitre, supplierName, invoiceNumber, recordedAt, notes } =
        req.body;

      const result = await prisma.$transaction(async (tx) => {
        const tank = await tx.dieselTank.findUnique({ where: { id: tankId } });
        if (!tank) throw new NotFoundError('Diesel tank not found.');
        if (req.scopedBranchId && tank.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Diesel tank not found in your branch.');
        }

        const openingBalance = Number(tank.currentBalanceLitres);
        const closingBalance = roundLitres(openingBalance + quantityLitres);
        const capacity = Number(tank.capacityLitres);

        if (closingBalance > capacity) {
          throw new ConflictError(
            `Purchase exceeds tank "${tank.name}" capacity (${capacity}L). Current: ${openingBalance}L, adding: ${quantityLitres}L.`
          );
        }

        const totalCost = roundMoney(quantityLitres * pricePerLitre);

        await tx.dieselTank.update({
          where: { id: tank.id },
          data: { currentBalanceLitres: closingBalance },
        });

        const record = await tx.dieselTransaction.create({
          data: {
            branchId: tank.branchId,
            tankId: tank.id,
            transactionType: DieselTransactionType.PURCHASE,
            openingBalance,
            quantityLitres,
            closingBalance,
            supplierName: supplierName.trim(),
            invoiceNumber: invoiceNumber?.trim() || null,
            pricePerLitre,
            totalCost,
            notes: notes?.trim() || null,
            recordedById: staff.id,
            recordedAt: recordedAt ? new Date(recordedAt) : new Date(),
          },
        });

        await recordAuditLog(tx, {
          branchId: tank.branchId,
          module: 'DIESEL',
          action: 'DIESEL_PURCHASED',
          entityType: 'DieselTransaction',
          entityId: record.id,
          summary: `Purchased ${quantityLitres}L diesel for "${tank.name}" at NGN ${pricePerLitre}/L (${openingBalance}L -> ${closingBalance}L).`,
          beforeData: { currentBalanceLitres: openingBalance },
          afterData: { currentBalanceLitres: closingBalance, totalCost, supplierName },
          staff,
        });

        return record;
      });

      res.status(201).json(
        successResponse({
          ...result,
          openingBalance: Number(result.openingBalance),
          quantityLitres: Number(result.quantityLitres),
          closingBalance: Number(result.closingBalance),
          pricePerLitre: result.pricePerLitre ? Number(result.pricePerLitre) : null,
          totalCost: Number(result.totalCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/diesel/consumption
 * Atomic consumption: Opening Balance - Consumed Litres = Closing Balance.
 * Flags abnormal consumption and low-level tank alerts automatically.
 */
dieselRouter.post(
  '/consumption',
  requireRole(...DIESEL_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: consumptionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const {
        tankId,
        generatorId,
        quantityLitres,
        runningHours,
        meterReadingBefore,
        meterReadingAfter,
        recordedAt,
        notes,
      } = req.body;

      const result = await prisma.$transaction(async (tx) => {
        const tank = await tx.dieselTank.findUnique({ where: { id: tankId } });
        if (!tank) throw new NotFoundError('Diesel tank not found.');
        if (req.scopedBranchId && tank.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Diesel tank not found in your branch.');
        }

        const openingBalance = Number(tank.currentBalanceLitres);
        const closingBalance = roundLitres(openingBalance - quantityLitres);
        if (closingBalance < 0) {
          throw new ConflictError(
            `Not enough diesel in "${tank.name}". Available: ${openingBalance}L, requested: ${quantityLitres}L.`
          );
        }

        let generator = null;
        if (generatorId) {
          generator = await tx.dieselGenerator.findUnique({ where: { id: generatorId } });
          if (!generator || generator.branchId !== tank.branchId) {
            throw new BadRequestError('Selected generator does not belong to this branch.');
          }
        }

        const derivedHours =
          runningHours !== undefined && runningHours !== null
            ? runningHours
            : meterReadingBefore !== undefined &&
              meterReadingBefore !== null &&
              meterReadingAfter !== undefined &&
              meterReadingAfter !== null &&
              meterReadingAfter >= meterReadingBefore
            ? roundLitres(meterReadingAfter - meterReadingBefore)
            : null;

        let isAbnormal = false;
        let abnormalNote: string | null = null;
        if (generator?.expectedLitresPerHour && derivedHours && derivedHours > 0) {
          const expectedRate = Number(generator.expectedLitresPerHour);
          const actualRate = roundLitres(quantityLitres / derivedHours);
          if (actualRate > expectedRate * 1.25) {
            isAbnormal = true;
            abnormalNote = `Abnormal burn rate: ${actualRate} L/hr vs expected ${expectedRate} L/hr (${generator.name}).`;
          }
        }

        await tx.dieselTank.update({
          where: { id: tank.id },
          data: { currentBalanceLitres: closingBalance },
        });

        if (generator && meterReadingAfter !== undefined && meterReadingAfter !== null) {
          await tx.dieselGenerator.update({
            where: { id: generator.id },
            data: { currentMeterHours: meterReadingAfter },
          });
        }

        const record = await tx.dieselTransaction.create({
          data: {
            branchId: tank.branchId,
            tankId: tank.id,
            generatorId: generator?.id ?? null,
            transactionType: DieselTransactionType.CONSUMPTION,
            openingBalance,
            quantityLitres,
            closingBalance,
            runningHours: derivedHours,
            meterReadingBefore: meterReadingBefore ?? null,
            meterReadingAfter: meterReadingAfter ?? null,
            isAbnormal,
            abnormalNote,
            notes: notes?.trim() || null,
            recordedById: staff.id,
            recordedAt: recordedAt ? new Date(recordedAt) : new Date(),
          },
        });

        if (isAbnormal && abnormalNote) {
          await createOpsNotification(tx, {
            branchId: tank.branchId,
            targetRoles: ['super_admin', 'branch_manager', 'utilities_manager'],
            module: 'DIESEL',
            severity: 'ALERT',
            title: `Abnormal Diesel Consumption Detected`,
            message: abnormalNote,
            entityType: 'DieselTransaction',
            entityId: record.id,
          });
        }

        if (closingBalance <= Number(tank.lowLevelThresholdLitres)) {
          await createOpsNotification(tx, {
            branchId: tank.branchId,
            targetRoles: ['super_admin', 'branch_manager', 'utilities_manager'],
            module: 'DIESEL',
            severity: 'WARNING',
            title: `Low Diesel Level: ${tank.name}`,
            message: `${tank.name} balance dropped to ${closingBalance}L (alert threshold: ${Number(tank.lowLevelThresholdLitres)}L).`,
            entityType: 'DieselTank',
            entityId: tank.id,
          });
        }

        await recordAuditLog(tx, {
          branchId: tank.branchId,
          module: 'DIESEL',
          action: 'DIESEL_CONSUMED',
          entityType: 'DieselTransaction',
          entityId: record.id,
          summary: `Issued ${quantityLitres}L diesel from "${tank.name}"${
            generator ? ` to ${generator.name}` : ''
          } (${openingBalance}L -> ${closingBalance}L).`,
          beforeData: { currentBalanceLitres: openingBalance },
          afterData: { currentBalanceLitres: closingBalance, runningHours: derivedHours, isAbnormal },
          staff,
        });

        return record;
      });

      res.status(201).json(
        successResponse({
          ...result,
          openingBalance: Number(result.openingBalance),
          quantityLitres: Number(result.quantityLitres),
          closingBalance: Number(result.closingBalance),
          runningHours: result.runningHours ? Number(result.runningHours) : null,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/diesel/dip-reading
 * Records manual tank-level dip reading (or digital sensor reading) and flags variance.
 */
dieselRouter.post(
  '/dip-reading',
  requireRole(...DIESEL_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: dipReadingSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { tankId, measuredLitres, notes } = req.body;

      const record = await prisma.$transaction(async (tx) => {
        const tank = await tx.dieselTank.findUnique({ where: { id: tankId } });
        if (!tank) throw new NotFoundError('Diesel tank not found.');
        if (req.scopedBranchId && tank.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Diesel tank not found in your branch.');
        }

        const bookBalance = Number(tank.currentBalanceLitres);
        const variance = roundLitres(measuredLitres - bookBalance);
        const isAbnormal = Math.abs(variance) > Math.max(50, bookBalance * 0.05);

        const created = await tx.dieselTransaction.create({
          data: {
            branchId: tank.branchId,
            tankId: tank.id,
            transactionType: DieselTransactionType.TANK_DIP_READING,
            openingBalance: bookBalance,
            quantityLitres: variance,
            closingBalance: measuredLitres,
            isAbnormal,
            abnormalNote: isAbnormal
              ? `Tank dip variance of ${variance}L (Book: ${bookBalance}L vs Measured: ${measuredLitres}L).`
              : null,
            notes: notes?.trim() || 'Manual tank dip level reading',
            recordedById: staff.id,
          },
        });

        await tx.dieselTank.update({
          where: { id: tank.id },
          data: { lastSensorReadingAt: new Date() },
        });

        if (isAbnormal) {
          await createOpsNotification(tx, {
            branchId: tank.branchId,
            targetRoles: ['super_admin', 'branch_manager', 'utilities_manager'],
            module: 'DIESEL',
            severity: 'ALERT',
            title: `Diesel Tank Variance: ${tank.name}`,
            message: `Measured ${measuredLitres}L vs system book balance ${bookBalance}L (difference: ${variance}L).`,
            entityType: 'DieselTransaction',
            entityId: created.id,
          });
        }

        await recordAuditLog(tx, {
          branchId: tank.branchId,
          module: 'DIESEL',
          action: 'TANK_DIP_READING',
          entityType: 'DieselTank',
          entityId: tank.id,
          summary: `Recorded dip level for "${tank.name}": ${measuredLitres}L (Book: ${bookBalance}L, Variance: ${variance}L).`,
          staff,
        });

        return created;
      });

      res.status(201).json(
        successResponse({
          ...record,
          openingBalance: Number(record.openingBalance),
          quantityLitres: Number(record.quantityLitres),
          closingBalance: Number(record.closingBalance),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);
