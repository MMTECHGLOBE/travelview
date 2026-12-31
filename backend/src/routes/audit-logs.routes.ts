import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../config/prisma';
import {
  authenticateJwt,
  attachStaffProfile,
  enforceBranchScope,
  requireRole,
  requireStaff,
} from '../middleware/auth.middleware';
import { successResponse } from '../utils/api-response';

/**
 * Append-only, strictly read-only Audit Log API (`GET /api/audit-logs`).
 * No POST, PATCH, PUT, or DELETE routes are exposed.
 */
export const auditLogsRouter = Router();

auditLogsRouter.use(authenticateJwt, attachStaffProfile, requireStaff);

auditLogsRouter.get(
  '/',
  requireRole('super_admin', 'corporate_viewer', 'branch_manager', 'accounts'),
  enforceBranchScope('branchId'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const branchFilter = req.scopedBranchId ? { branchId: req.scopedBranchId } : {};
      const moduleFilter =
        typeof req.query.module === 'string' && req.query.module.trim() && req.query.module !== 'ALL'
          ? { module: req.query.module.trim().toUpperCase() }
          : {};
      const actionFilter =
        typeof req.query.action === 'string' && req.query.action.trim() && req.query.action !== 'ALL'
          ? { action: req.query.action.trim() }
          : {};
      const entityTypeFilter =
        typeof req.query.entityType === 'string' && req.query.entityType.trim()
          ? { entityType: req.query.entityType.trim() }
          : {};
      const entityIdFilter =
        typeof req.query.entityId === 'string' && req.query.entityId.trim()
          ? { entityId: req.query.entityId.trim() }
          : {};

      const rawLimit = Number(req.query.limit);
      const take = Number.isFinite(rawLimit)
        ? Math.min(500, Math.max(1, Math.trunc(rawLimit)))
        : 100;

      const logs = await prisma.auditLog.findMany({
        where: {
          ...branchFilter,
          ...moduleFilter,
          ...actionFilter,
          ...entityTypeFilter,
          ...entityIdFilter,
        },
        include: {
          branch: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
        take,
      });

      res.json(
        successResponse(
          logs.map((entry) => ({
            id: entry.id,
            userId: entry.performedById,
            performedById: entry.performedById,
            performedByName: entry.performedByName,
            performedByRole: entry.performedByRole,
            branchId: entry.branchId,
            branch: entry.branch,
            module: entry.module,
            action: entry.action,
            entityType: entry.entityType,
            entityId: entry.entityId,
            summary: entry.summary,
            metadata: entry.metadata,
            beforeData: entry.beforeData,
            afterData: entry.afterData,
            createdAt: entry.createdAt,
          }))
        )
      );
    } catch (err) {
      next(err);
    }
  }
);
