import { RequestHandler, Router } from 'express';
import { authRouter } from './auth.routes';
import { meRouter } from './me.routes';
import { staffRouter } from './staff.routes';
import { branchesRouter } from './branches.routes';
import { healthRouter } from './health.routes';
import { availabilityRouter } from './availability.routes';
import { bookingsRouter } from './bookings.routes';
import { paymentsRouter, webhooksRouter } from './payments.routes';
import { opsRouter } from './operations.routes';
import { settingsRouter } from './settings.routes';
import { storeRouter } from './store.routes';
import { kitchenRouter } from './kitchen.routes';
import { maintenanceRouter } from './maintenance.routes';
import { dieselRouter } from './diesel.routes';
import { electricityRouter } from './electricity.routes';
import { opsHubRouter } from './ops-hub.routes';
import { auditLogsRouter } from './audit-logs.routes';
import { ensureOpsSchemaReady } from '../services/ops-bootstrap.service';

export const apiRouter = Router();

const ensureOpsMiddleware: RequestHandler = (_req, _res, next) => {
  ensureOpsSchemaReady()
    .then(() => next())
    .catch(next);
};

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/me', meRouter);
apiRouter.use('/staff', ensureOpsMiddleware, staffRouter);
apiRouter.use('/branches', ensureOpsMiddleware, branchesRouter);
apiRouter.use('/availability', ensureOpsMiddleware, availabilityRouter);
apiRouter.use('/bookings', bookingsRouter);
apiRouter.use('/payments', paymentsRouter);
apiRouter.use('/webhooks', webhooksRouter);
apiRouter.use('/ops', ensureOpsMiddleware);
apiRouter.use('/ops/store', storeRouter);
apiRouter.use('/ops/kitchen', kitchenRouter);
apiRouter.use('/ops/maintenance', maintenanceRouter);
apiRouter.use('/ops/diesel', dieselRouter);
apiRouter.use('/ops/electricity', electricityRouter);
apiRouter.use('/ops/hub', opsHubRouter);
apiRouter.use('/ops', opsRouter);
apiRouter.use('/audit-logs', ensureOpsMiddleware, auditLogsRouter);
apiRouter.use('/settings', settingsRouter);
