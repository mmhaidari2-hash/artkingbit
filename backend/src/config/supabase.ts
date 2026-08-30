import { createClient } from '@supabase/supabase-js';
import { requireEnv } from './env';

const SUPABASE_URL = requireEnv('SUPABASE_URL');

/** Anon-key client: subject to row level security. Used for the Supabase Auth API. */
export const supabase = createClient(SUPABASE_URL, requireEnv('SUPABASE_ANON_KEY'));

/** Service-role client: bypasses row level security. Never expose to the browser. */
export const supabaseAdmin = createClient(SUPABASE_URL, requireEnv('SUPABASE_SERVICE_ROLE_KEY'));
