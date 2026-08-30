import { randomBytes } from 'crypto';

process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || randomBytes(32).toString('hex');
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://dummy.supabase.co';
process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'dummy-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'dummy-service-role-key';
process.env.APP_DOMAIN = process.env.APP_DOMAIN || 'localhost:5173';
process.env.CORS_ORIGINS = process.env.CORS_ORIGINS || 'http://localhost:5173';
process.env.TRUST_PROXY_HOPS = process.env.TRUST_PROXY_HOPS || '0';
// Empty string keeps dotenv from re-loading REDIS_URL out of backend/.env.
process.env.REDIS_URL = '';
