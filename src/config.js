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
  GEMINI_MODEL: z.string().default('gemini-flash-lite-latest')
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

