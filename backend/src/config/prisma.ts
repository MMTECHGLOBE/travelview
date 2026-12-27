import { PrismaClient } from '@prisma/client';
import { env } from './env';

function normalizePrismaDatabaseUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  // Supabase transaction pooler (:6543) requires pgbouncer=true for Prisma
  if (rawUrl.includes(':6543') && !rawUrl.includes('pgbouncer=true')) {
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}pgbouncer=true&connection_limit=5`;
  }
  return rawUrl;
}

declare global {
  // eslint-disable-next-line no-var
  var __travelViewPrisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  global.__travelViewPrisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: normalizePrismaDatabaseUrl(env.DATABASE_URL),
      },
    },
    transactionOptions: {
      maxWait: 10000,
      timeout: 30000,
    },
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  global.__travelViewPrisma = prisma;
}

export async function checkDatabaseHealth(): Promise<{
  status: 'connected' | 'disconnected';
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: 'connected',
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      status: 'disconnected',
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Database connection failed',
    };
  }
}

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
