import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * Optional Supabase Storage client used solely for branding image uploads
 * when both `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are explicitly set.
 * Authentication and database operations NEVER use Supabase.
 */
export const supabaseAdmin: SupabaseClient | null =
  env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
    : null;
