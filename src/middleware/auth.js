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
    req.auth = { userId: payload.sub, role, metadata };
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

