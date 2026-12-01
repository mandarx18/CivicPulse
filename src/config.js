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

function toOrigin(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withProto).origin;
  } catch {
    return null;
  }
}

export function buildAllowedOrigins({
  frontendOrigin,
  authorizedPartiesRaw = '',
  vercelOrigins = [],
} = {}) {
  const origins = new Set();
  for (const part of String(authorizedPartiesRaw).split(',')) {
    const origin = toOrigin(part);
    if (origin) origins.add(origin);
  }
  const normalizedFrontend = toOrigin(frontendOrigin);
  if (normalizedFrontend) origins.add(normalizedFrontend);
  for (const host of vercelOrigins) {
    const origin = toOrigin(host);
    if (origin) origins.add(origin);
  }
  return [...origins];
}

const resolvedEnv = {
  ...process.env,
  FRONTEND_ORIGIN:
    process.env.FRONTEND_ORIGIN ||
    toOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
    toOrigin(process.env.VERCEL_URL),
};

const parsed = schema.safeParse(resolvedEnv);
if (!parsed.success) {
  console.error('Invalid environment configuration:', z.prettifyError(parsed.error));
  process.exit(1);
}

const authorizedParties = buildAllowedOrigins({
  frontendOrigin: parsed.data.FRONTEND_ORIGIN,
  authorizedPartiesRaw: parsed.data.CLERK_AUTHORIZED_PARTIES,
  vercelOrigins: [
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
  ],
});

export const config = {
  ...parsed.data,
  authorizedParties,
  isProduction: parsed.data.NODE_ENV === 'production'
};

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  const normalized = toOrigin(origin);
  if (normalized && config.authorizedParties.includes(normalized)) return true;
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

