import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '../config.js';
import { AppError } from '../lib/errors.js';
import { getClerkUser, setClerkUserRole } from '../services/clerk.js';

const jwks = createRemoteJWKSet(new URL(config.CLERK_JWKS_URL));
const roles = new Set(['admin', 'citizen', 'worker']);

async function authenticate(req, required) {
  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    if (required) throw new AppError(401, 'Bearer token required');
    return;
  }
  try {
    const options = { issuer: config.CLERK_ISSUER, clockTolerance: 5 };
    if (config.CLERK_AUDIENCE) options.audience = config.CLERK_AUDIENCE;
    const { payload } = await jwtVerify(token, jwks, options);
    if (payload.azp && !config.authorizedParties.includes(payload.azp)) throw new AppError(401, 'Unauthorized token origin');
    let clerkUser = await getClerkUser(payload.sub);
    let metadata = clerkUser.public_metadata ?? {};
    let role = metadata.role;

    if (!role) {
      // Recheck Clerk without the short cache before assigning the safe
      // default, so a newly assigned admin/worker role is never overwritten.
      clerkUser = await getClerkUser(payload.sub, { fresh: true });
      metadata = clerkUser.public_metadata ?? {};
      role = metadata.role;
    }

    if (!role) {
      clerkUser = await setClerkUserRole(payload.sub, 'citizen');
      metadata = clerkUser.public_metadata ?? { role: 'citizen' };
      role = 'citizen';
    }

    if (!roles.has(role)) throw new AppError(403, 'Invalid account role');
    const primaryEmail =
      clerkUser.email_addresses?.find((item) => item.id === clerkUser.primary_email_address_id)?.email_address ??
      clerkUser.email_addresses?.[0]?.email_address ??
      null;
    const primaryPhone =
      clerkUser.phone_numbers?.find((item) => item.id === clerkUser.primary_phone_number_id)?.phone_number ??
      clerkUser.phone_numbers?.[0]?.phone_number ??
      null;
    const fullName = [clerkUser.first_name, clerkUser.last_name].filter(Boolean).join(' ').trim();
    const displayName =
      fullName ||
      metadata.name ||
      clerkUser.username ||
      (primaryEmail ? primaryEmail.split('@')[0] : null) ||
      'Civic User';
    req.auth = { userId: payload.sub, role, metadata, name: displayName, phone: primaryPhone };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(401, 'Invalid or expired token');
  }
}

export const requireAuth = (req, _res, next) => authenticate(req, true).then(() => next(), next);
export const optionalAuth = (req, _res, next) => authenticate(req, false).then(() => next(), next);
export const allowRoles = (...allowed) => (req, _res, next) => {
  if (!req.auth || !allowed.includes(req.auth.role)) return next(new AppError(403, 'Insufficient role'));
  next();
};

