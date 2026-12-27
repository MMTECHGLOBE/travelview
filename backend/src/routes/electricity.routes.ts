import { Router, Request, Response, NextFunction } from 'express';
import { ElectricityMeterType, UtilityBillStatus } from '@prisma/client';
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
import { BadRequestError, NotFoundError } from '../utils/errors';

export const electricityRouter = Router();

electricityRouter.use(authenticateJwt, attachStaffProfile, requireStaff);

const idParamSchema = z.object({ id: uuidSchema });

const ELEC_READ_ROLES = [
  'super_admin',
  'corporate_viewer',
  'branch_manager',
  'utilities_manager',
  'accounts',
  'maintenance_supervisor',
] as const;

const ELEC_WRITE_ROLES = [
  'super_admin',
  'branch_manager',
  'utilities_manager',
] as const;

const createMeterSchema = z.object({
  branchId: uuidSchema.optional(),
  name: z.string().min(2).max(120),
  meterNumber: z.string().min(2).max(80),
  meterType: z.nativeEnum(ElectricityMeterType).default(ElectricityMeterType.GRID),
  tariffPerKwh: z.coerce.number().positive(),
  expectedDailyMaxKwh: z.coerce.number().positive().optional().nullable(),
  lastReadingKwh: z.coerce.number().min(0).default(0),
});

const updateMeterSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  tariffPerKwh: z.coerce.number().positive().optional(),
  expectedDailyMaxKwh: z.coerce.number().positive().optional().nullable(),
});

const createReadingSchema = z.object({
  branchId: uuidSchema.optional(),
  meterId: uuidSchema,
  previousReadingKwh: z.coerce.number().min(0),
  currentReadingKwh: z.coerce.number().min(0),
  readingDate: z.string().optional(),
  notes: z.string().max(400).optional().nullable(),
});

const createBillSchema = z.object({
  branchId: uuidSchema.optional(),
  meterId: uuidSchema.optional().nullable(),
  billingPeriod: z.string().min(2).max(80),
  providerName: z.string().min(2).max(120),
  unitsBilledKwh: z.coerce.number().min(0).optional().nullable(),
  billAmount: z.coerce.number().positive(),
  amountPaid: z.coerce.number().min(0).default(0),
  paymentMethod: z.string().max(60).optional().nullable(),
  paymentReference: z.string().max(120).optional().nullable(),
  dueDate: z.string().optional().nullable(),
});

const createOutageSchema = z.object({
  branchId: uuidSchema.optional(),
  startedAt: z.string(),
  endedAt: z.string().optional().nullable(),
  generatorUsed: z.boolean().default(true),
  notes: z.string().max(500).optional().nullable(),
});

function roundKwh(v: number): number {
  return Math.round(v * 100) / 100;
}

function resolveBranchId(req: Request): string {
  const branchId =
    req.scopedBranchId || (typeof req.body?.branchId === 'string' ? req.body.branchId : undefined);
  if (!branchId) throw new BadRequestError('Please select a branch for this electricity record.');
  return branchId;
}

/**
 * GET /api/ops/electricity/overview
 */
electricityRouter.get(
  '/overview',
  requireRole(...ELEC_READ_ROLES),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};

      const [meters, readings, bills, outages, branches] = await Promise.all([
        prisma.electricityMeter.findMany({
          where: { ...branchFilter, isActive: true },
          include: { branch: { select: { id: true, name: true } } },
          orderBy: { name: 'asc' },
        }),
        prisma.electricityReading.findMany({
          where: branchFilter,
          include: {
            branch: { select: { id: true, name: true } },
            meter: { select: { id: true, name: true, meterNumber: true, meterType: true } },
            recordedBy: { select: { id: true, fullName: true } },
          },
          orderBy: { readingDate: 'desc' },
          take: 150,
        }),
        prisma.electricityBill.findMany({
          where: branchFilter,
          include: {
            branch: { select: { id: true, name: true } },
            meter: { select: { id: true, name: true } },
            recordedBy: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 80,
        }),
        prisma.powerOutageLog.findMany({
          where: branchFilter,
          include: {
            branch: { select: { id: true, name: true } },
            recordedBy: { select: { id: true, fullName: true } },
          },
          orderBy: { startedAt: 'desc' },
          take: 80,
        }),
        prisma.branch.findMany({
          where: { isActive: true },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        }),
      ]);

      const totalGridKwh = roundKwh(
        readings
          .filter((r) => r.meter.meterType === 'GRID')
          .reduce((sum, r) => sum + Number(r.unitsConsumedKwh), 0)
      );
      const totalGeneratorSubmeterKwh = roundKwh(
        readings
          .filter((r) => r.meter.meterType === 'GENERATOR_SUBMETER')
          .reduce((sum, r) => sum + Number(r.unitsConsumedKwh), 0)
      );
      const totalEstimatedCost = roundMoney(
        readings.reduce((sum, r) => sum + Number(r.estimatedCost), 0)
      );
      const totalBillsPaid = roundMoney(
        bills.reduce((sum, b) => sum + Number(b.amountPaid), 0)
      );
      const abnormalReadingsCount = readings.filter((r) => r.isAbnormal).length;
      const totalOutageHours = roundKwh(
        outages.reduce((sum, o) => sum + (o.durationMinutes ?? 0), 0) / 60
      );

      // Branch comparison (strictly electricity kWh & cost, never mixed with diesel)
      const branchComparison = branches.map((b) => {
        const bReadings = readings.filter((r) => r.branchId === b.id);
        const bBills = bills.filter((bl) => bl.branchId === b.id);
        return {
          branchId: b.id,
          branchName: b.name,
          totalKwh: roundKwh(bReadings.reduce((s, r) => s + Number(r.unitsConsumedKwh), 0)),
          estimatedCost: roundMoney(bReadings.reduce((s, r) => s + Number(r.estimatedCost), 0)),
          billsPaid: roundMoney(bBills.reduce((s, bl) => s + Number(bl.amountPaid), 0)),
        };
      });

      res.json(
        successResponse({
          summary: {
            totalMeters: meters.length,
            totalGridKwh,
            totalGeneratorSubmeterKwh,
            totalEstimatedCost,
            totalBillsPaid,
            abnormalReadingsCount,
            totalOutageHours,
          },
          branchComparison,
          meters: meters.map((m) => ({
            ...m,
            tariffPerKwh: Number(m.tariffPerKwh),
            expectedDailyMaxKwh: m.expectedDailyMaxKwh ? Number(m.expectedDailyMaxKwh) : null,
            lastReadingKwh: Number(m.lastReadingKwh),
          })),
          readings: readings.map((r) => ({
            ...r,
            previousReadingKwh: Number(r.previousReadingKwh),
            currentReadingKwh: Number(r.currentReadingKwh),
            unitsConsumedKwh: Number(r.unitsConsumedKwh),
            tariffPerKwh: Number(r.tariffPerKwh),
            estimatedCost: Number(r.estimatedCost),
          })),
          bills: bills.map((b) => ({
            ...b,
            unitsBilledKwh: b.unitsBilledKwh ? Number(b.unitsBilledKwh) : null,
            billAmount: Number(b.billAmount),
            amountPaid: Number(b.amountPaid),
          })),
          outages,
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/electricity/meters
 */
electricityRouter.post(
  '/meters',
  requireRole(...ELEC_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createMeterSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;

      const meter = await prisma.electricityMeter.create({
        data: {
          branchId,
          name: req.body.name.trim(),
          meterNumber: req.body.meterNumber.trim(),
          meterType: req.body.meterType,
          tariffPerKwh: req.body.tariffPerKwh,
          expectedDailyMaxKwh: req.body.expectedDailyMaxKwh ?? null,
          lastReadingKwh: req.body.lastReadingKwh ?? 0,
        },
      });

      await recordAuditLog(prisma, {
        branchId,
        module: 'ELECTRICITY',
        action: 'METER_CREATED',
        entityType: 'ElectricityMeter',
        entityId: meter.id,
        summary: `Registered electricity meter "${meter.name}" (#${meter.meterNumber}, NGN ${Number(meter.tariffPerKwh)}/kWh).`,
        staff,
      });

      res.status(201).json(
        successResponse({
          ...meter,
          tariffPerKwh: Number(meter.tariffPerKwh),
          expectedDailyMaxKwh: meter.expectedDailyMaxKwh ? Number(meter.expectedDailyMaxKwh) : null,
          lastReadingKwh: Number(meter.lastReadingKwh),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/ops/electricity/meters/:id
 * Allows authorized staff to update electricity tariff per kWh or daily alert threshold.
 */
electricityRouter.patch(
  '/meters/:id',
  requireRole(...ELEC_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ params: idParamSchema, body: updateMeterSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const existing = await prisma.electricityMeter.findUnique({ where: { id: req.params.id } });
      if (!existing) throw new NotFoundError('Electricity meter not found.');
      if (req.scopedBranchId && existing.branchId !== req.scopedBranchId) {
        throw new NotFoundError('Electricity meter not found in your branch.');
      }

      const updated = await prisma.electricityMeter.update({
        where: { id: existing.id },
        data: {
          ...(req.body.name !== undefined ? { name: req.body.name.trim() } : {}),
          ...(req.body.tariffPerKwh !== undefined ? { tariffPerKwh: req.body.tariffPerKwh } : {}),
          ...(req.body.expectedDailyMaxKwh !== undefined
            ? { expectedDailyMaxKwh: req.body.expectedDailyMaxKwh }
            : {}),
        },
      });

      await recordAuditLog(prisma, {
        branchId: existing.branchId,
        module: 'ELECTRICITY',
        action: 'METER_TARIFF_UPDATED',
        entityType: 'ElectricityMeter',
        entityId: existing.id,
        summary: `Updated meter "${updated.name}" tariff to NGN ${Number(updated.tariffPerKwh)}/kWh.`,
        beforeData: { tariffPerKwh: Number(existing.tariffPerKwh) },
        afterData: { tariffPerKwh: Number(updated.tariffPerKwh) },
        staff,
      });

      res.json(
        successResponse({
          ...updated,
          tariffPerKwh: Number(updated.tariffPerKwh),
          lastReadingKwh: Number(updated.lastReadingKwh),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/electricity/readings
 * Automatically calculates unitsConsumed = current - previous and estimatedCost = units * tariffPerKwh.
 */
electricityRouter.post(
  '/readings',
  requireRole(...ELEC_WRITE_ROLES),
  enforceBranchScope('branchId'),
  validateRequest({ body: createReadingSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = req.staff!;
      const { meterId, previousReadingKwh, currentReadingKwh, readingDate, notes } = req.body;

      if (currentReadingKwh < previousReadingKwh) {
        throw new BadRequestError('Current meter reading cannot be lower than the previous reading.');
      }

      const result = await prisma.$transaction(async (tx) => {
        const meter = await tx.electricityMeter.findUnique({ where: { id: meterId } });
        if (!meter) throw new NotFoundError('Electricity meter not found.');
        if (req.scopedBranchId && meter.branchId !== req.scopedBranchId) {
          throw new NotFoundError('Electricity meter not found in your branch.');
        }

        const unitsConsumedKwh = roundKwh(currentReadingKwh - previousReadingKwh);
        const tariffPerKwh = Number(meter.tariffPerKwh);
        const estimatedCost = roundMoney(unitsConsumedKwh * tariffPerKwh);

        const maxExpected = meter.expectedDailyMaxKwh ? Number(meter.expectedDailyMaxKwh) : null;
        const isAbnormal = Boolean(maxExpected && unitsConsumedKwh > maxExpected);
        const abnormalNote = isAbnormal
          ? `Electricity usage (${unitsConsumedKwh} kWh) exceeded configured threshold (${maxExpected} kWh) on ${meter.name}.`
          : null;

        await tx.electricityMeter.update({
          where: { id: meter.id },
          data: { lastReadingKwh: currentReadingKwh },
        });

        const reading = await tx.electricityReading.create({
          data: {
            branchId: meter.branchId,
            meterId: meter.id,
            previousReadingKwh,
            currentReadingKwh,
            unitsConsumedKwh,
            tariffPerKwh,
            estimatedCost,
            isAbnormal,
            abnormalNote,
            notes: notes?.trim() || null,
            readingDate: readingDate ? new Date(readingDate) : new Date(),
            recordedById: staff.id,
          },
        });

        if (isAbnormal && abnormalNote) {
          await createOpsNotification(tx, {
            branchId: meter.branchId,
            targetRoles: ['super_admin', 'branch_manager', 'utilities_manager'],
            module: 'ELECTRICITY',
            severity: 'ALERT',
            title: `High Electricity Usage Alert: ${meter.name}`,
            message: abnormalNote,
            entityType: 'ElectricityReading',
            entityId: reading.id,
          });
        }

        await recordAuditLog(tx, {
          branchId: meter.branchId,
          module: 'ELECTRICITY',
          action: 'READING_RECORDED',
          entityType: 'ElectricityReading',
          entityId: reading.id,
          summary: `Recorded ${meter.name} reading: ${previousReadingKwh} -> ${currentReadingKwh} kWh (${unitsConsumedKwh} kWh = NGN ${estimatedCost}).`,
          afterData: { unitsConsumedKwh, tariffPerKwh, estimatedCost, isAbnormal },
          staff,
        });

        return reading;
      });

      res.status(201).json(
        successResponse({
          ...result,
          previousReadingKwh: Number(result.previousReadingKwh),
          currentReadingKwh: Number(result.currentReadingKwh),
          unitsConsumedKwh: Number(result.unitsConsumedKwh),
          tariffPerKwh: Number(result.tariffPerKwh),
          estimatedCost: Number(result.estimatedCost),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/electricity/bills
 */
electricityRouter.post(
  '/bills',
  requireRole(...ELEC_WRITE_ROLES, 'accounts'),
  enforceBranchScope('branchId'),
  validateRequest({ body: createBillSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;
      const {
        meterId,
        billingPeriod,
        providerName,
        unitsBilledKwh,
        billAmount,
        amountPaid,
        paymentMethod,
        paymentReference,
        dueDate,
      } = req.body;

      const paymentStatus: UtilityBillStatus =
        amountPaid >= billAmount
          ? UtilityBillStatus.PAID
          : amountPaid > 0
          ? UtilityBillStatus.PARTIAL
          : UtilityBillStatus.UNPAID;

      const bill = await prisma.electricityBill.create({
        data: {
          branchId,
          meterId: meterId || null,
          billingPeriod: billingPeriod.trim(),
          providerName: providerName.trim(),
          unitsBilledKwh: unitsBilledKwh ?? null,
          billAmount,
          amountPaid,
          paymentStatus,
          paymentMethod: paymentMethod?.trim() || null,
          paymentReference: paymentReference?.trim() || null,
          paidAt: amountPaid > 0 ? new Date() : null,
          dueDate: dueDate ? new Date(dueDate) : null,
          recordedById: staff.id,
        },
      });

      await recordAuditLog(prisma, {
        branchId,
        module: 'ELECTRICITY',
        action: 'BILL_RECORDED',
        entityType: 'ElectricityBill',
        entityId: bill.id,
        summary: `Recorded electricity bill (${billingPeriod.trim()}, ${providerName.trim()}): NGN ${billAmount} (${paymentStatus}).`,
        staff,
      });

      res.status(201).json(
        successResponse({
          ...bill,
          unitsBilledKwh: bill.unitsBilledKwh ? Number(bill.unitsBilledKwh) : null,
          billAmount: Number(bill.billAmount),
          amountPaid: Number(bill.amountPaid),
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ops/electricity/outages
 */
electricityRouter.post(
  '/outages',
  requireRole(...ELEC_WRITE_ROLES, 'maintenance_supervisor'),
  enforceBranchScope('branchId'),
  validateRequest({ body: createOutageSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchId = resolveBranchId(req);
      const staff = req.staff!;
      const startedAt = new Date(req.body.startedAt);
      const endedAt = req.body.endedAt ? new Date(req.body.endedAt) : null;
      const durationMinutes =
        endedAt && endedAt.getTime() >= startedAt.getTime()
          ? Math.round((endedAt.getTime() - startedAt.getTime()) / 60_000)
          : null;

      const outage = await prisma.powerOutageLog.create({
        data: {
          branchId,
          startedAt,
          endedAt,
          durationMinutes,
          generatorUsed: req.body.generatorUsed ?? true,
          notes: req.body.notes?.trim() || null,
          recordedById: staff.id,
        },
      });

      await recordAuditLog(prisma, {
        branchId,
        module: 'ELECTRICITY',
        action: 'OUTAGE_LOGGED',
        entityType: 'PowerOutageLog',
        entityId: outage.id,
        summary: `Logged power outage (${durationMinutes !== null ? `${durationMinutes} mins` : 'ongoing'}, generator used: ${outage.generatorUsed ? 'Yes' : 'No'}).`,
        staff,
      });

      res.status(201).json(successResponse(outage));
    } catch (err) {
      next(err);
    }
  }
);
