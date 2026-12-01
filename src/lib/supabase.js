import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';
import { AppError } from './errors.js';

export const supabase = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

export function unwrap({ data, error }, message = 'Database operation failed') {
  if (error) throw new AppError(500, message, error.message);
  return data;
}

export async function signedPhotoUrl(path, expiresIn = 3600) {
  if (!path) return null;
  const result = await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).createSignedUrl(path, expiresIn);
  return unwrap(result, 'Could not create photo URL').signedUrl;
}

export async function resolvePhotoUrl(path, fallbackUrl = null, expiresIn = 3600) {
  if (!path) return null;
  try {
    return await signedPhotoUrl(path, expiresIn);
  } catch (error) {
    console.warn('Could not sign storage URL, using proxy fallback:', error?.message || error);
    return fallbackUrl || null;
  }
}

