import express, { Request } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { disconnectPrisma } from './config/prisma';
import { apiRouter } from './routes';
import { healthRouter } from './routes/health.routes';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { startBookingHoldExpiryWorker } from './services/booking-expiry.worker';
import { ensureOpsSchemaReady } from './services/ops-bootstrap.service';

const app = express();

// 1. Security Headers & Cross-Origin Policy (Safari-safe for Vercel -> Render API calls)
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = env.CORS_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      const isVercelPreviewOrProd =
        typeof origin === 'string' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
      const isLocalDev =
        typeof origin === 'string' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
      if (
        !origin ||
        allowedOrigins.includes('*') ||
        allowedOrigins.includes(origin) ||
        isVercelPreviewOrProd ||
        isLocalDev
      ) {
        callback(null, true);
      } else {
        callback(new Error(`Origin "${origin}" is not allowed by CORS policy.`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-paystack-signature'],
  })
);

// Preserve raw body buffer for Paystack HMAC SHA-512 webhook verification
app.use(
  express.json({
    limit: '15mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// 2. Health Probe
app.use('/health', healthRouter);
app.get('/', (_req, res) => {
  res.redirect('/health');
});

// 3. API Routes (/api/me, /api/staff, /api/branches, /api/availability, /api/bookings, /api/payments, /api/webhooks, /api/ops)
app.use('/api', apiRouter);

// 4. Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

// 5. Background Hold-Expiry Worker & Server Lifecycle (skipped in Vercel Serverless runtime)
if (!process.env.VERCEL) {
  const holdExpiryTimer = startBookingHoldExpiryWorker(60_000);

  ensureOpsSchemaReady().catch((err) => {
    console.error('[OpsBootstrap] Startup schema check failed (will retry on request):', err);
  });

  const server = app.listen(env.PORT, () => {
    console.log('==============================================================');
    console.log(' TRAVEL VIEW HOTEL MULTI-BRANCH HOSPITALITY API (v2.0)');
    console.log(` Environment : ${env.NODE_ENV}`);
    console.log(` Port        : ${env.PORT}`);
    console.log(` Health      : http://localhost:${env.PORT}/health`);
    console.log(` API Root    : http://localhost:${env.PORT}/api`);
    console.log('==============================================================');
  });

  const shutdown = async (signal: string) => {
    console.log(`\n[Server] Received ${signal}. Draining HTTP & Prisma connections...`);
    clearInterval(holdExpiryTimer);
    server.close(async () => {
      try {
        await disconnectPrisma();
        process.exit(0);
      } catch (err) {
        console.error('[Server] Error during shutdown:', err);
        process.exit(1);
      }
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export default app;
