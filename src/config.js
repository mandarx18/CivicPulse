import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  FRONTEND_ORIGIN: z.string().url(),
  CLERK_SECRET_KEY: z.string().min(1),
  CLERK_JWKS_URL: z.string().url(),
  CLERK_ISSUER: z.string().url(),
  CLERK_AUTHORIZED_PARTIES: z.string().min(1),
  CLERK_AUDIENCE: z.string().optional().default(''),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  SUPABASE_STORAGE_BUCKET: z.string().default('civicpulse-private'),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  ACCOUNTABILITY_THRESHOLD_DAYS: z.coerce.number().int().min(1).default(2),
  PUBLIC_BASE_URL: z.string().url().optional().or(z.literal('')).default(''),
  CRON_SECRET: z.string().min(16).optional().default('')
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = {
  ...parsed.data,
  authorizedParties: parsed.data.CLERK_AUTHORIZED_PARTIES.split(',').map((v) => v.trim()),
  isProduction: parsed.data.NODE_ENV === 'production'
};

export function isAllowedOrigin(origin) {
  if (!origin || config.authorizedParties.includes(origin)) return true;
  if (config.isProduction) return false;

  try {
    const { protocol, hostname } = new URL(origin);
    if (!['http:', 'https:'].includes(protocol)) return false;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true;
    if (hostname.endsWith('.local')) return true;
    if (/^10\./.test(hostname) || /^192\.168\./.test(hostname)) return true;
    const match = hostname.match(/^172\.(\d{1,2})\./);
    return Boolean(match && Number(match[1]) >= 16 && Number(match[1]) <= 31);
  } catch {
    return false;
  }
}

