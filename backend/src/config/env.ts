import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const DEFAULT_SUPABASE_URL = 'https://eyxorfozdtpysnsdwkib.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_h-sttQXNSVGqSSoNa3p7fw_RrFbQU-J';

const emptyToUndefined = (val: unknown) =>
  typeof val === 'string' && val.trim() === ''
    ? undefined
    : typeof val === 'string'
    ? val.trim()
    : val;

const sanitizeSupabaseUrl = (val: unknown) => {
  if (typeof val !== 'string' || !val.trim()) return DEFAULT_SUPABASE_URL;
  const cleaned = val.trim().replace(/^['"]|['"]$/g, '');
  if (
    cleaned.startsWith('postgresql://') ||
    cleaned.startsWith('postgres://') ||
    cleaned.includes('host=')
  ) {
    return DEFAULT_SUPABASE_URL;
  }
  return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
};

const sanitizeFrontendUrl = (val: unknown) => {
  if (typeof val !== 'string' || !val.trim()) {
    return process.env.NODE_ENV === 'production'
      ? 'https://travelview.vercel.app'
      : 'http://localhost:3000';
  }
  const cleaned = val.trim().replace(/^['"]|['"]$/g, '');
  return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
};

const envSchema = z.object({
  NODE_ENV: z.preprocess(
    (val) => (typeof val === 'string' ? val.toLowerCase().trim() || undefined : val),
    z.enum(['development', 'test', 'production']).default('development')
  ),
  PORT: z.coerce.number().int().positive().default(10000),
  CORS_ORIGIN: z.preprocess(
    emptyToUndefined,
    z.string().default('http://localhost:3000,https://travelview.vercel.app')
  ),
  FRONTEND_URL: z.preprocess(sanitizeFrontendUrl, z.string().url()),

  // Self-Hosted JWT Authentication (Coolify)
  JWT_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().min(16).default('travelview-selfhosted-jwt-secret-change-in-prod-2026')
  ),

  // Legacy Supabase Auth & Admin (Optional — no longer required for self-hosted auth)
  SUPABASE_URL: z.preprocess(sanitizeSupabaseUrl, z.string().url()),
  SUPABASE_ANON_KEY: z.preprocess(
    emptyToUndefined,
    z.string().min(10).default(DEFAULT_SUPABASE_PUBLISHABLE_KEY)
  ),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(emptyToUndefined, z.string().optional()),

  // PostgreSQL
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().min(10, 'DATABASE_URL is required')),
  DIRECT_URL: z.preprocess(emptyToUndefined, z.string().optional()),

  // Payments (Phase 4)
  PAYSTACK_SECRET_KEY: z.string().optional(),
  PAYSTACK_PUBLIC_KEY: z.string().optional(),

  // Notifications (Phase 4)
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('"Travel View Hotel" <reservations@travelviewhotel.com>'),
  SMS_PROVIDER: z.enum(['mock', 'termii', 'twilio']).default('mock'),
  TERMII_API_KEY: z.string().optional(),
  TERMII_SENDER_ID: z.string().default('TravelView'),

  // Monitoring (Phase 6)
  SENTRY_DSN: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    console.error(`[Env] Invalid backend environment configuration:\n${details}`);
    throw new Error('Backend environment validation failed. Check backend/.env against backend/.env.example.');
  }
  return parsed.data;
}

export const env = loadEnv();
