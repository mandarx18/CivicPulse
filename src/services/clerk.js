import { config } from '../config.js';
import { AppError } from '../lib/errors.js';

const cache = new Map();
const CACHE_TTL_MS = 60_000;

async function clerkRequest(path, options = {}) {
  const response = await fetch(`https://api.clerk.com/v1${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${config.CLERK_SECRET_KEY}`,
      'Content-Type': 'application/json',
      ...options.headers
    },
    signal: AbortSignal.timeout(10_000)
  });

  if (!response.ok) {
    const body = await response.text();
    throw new AppError(response.status === 404 ? 404 : 502, 'Clerk operation failed', body);
  }
  return response.json();
}

export async function getClerkUser(userId, { fresh = false } = {}) {
  const cached = cache.get(userId);
  if (!fresh && cached && Date.now() - cached.savedAt < CACHE_TTL_MS) return cached.user;
  const user = await clerkRequest(`/users/${encodeURIComponent(userId)}`);
  cache.set(userId, { user, savedAt: Date.now() });
  return user;
}

export async function listClerkUsers({ limit = 100, offset = 0, query = '' } = {}) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (query) params.set('query', query);
  const result = await clerkRequest(`/users?${params}`);
  return Array.isArray(result) ? { data: result, totalCount: result.length } : result;
}

export async function setClerkUserRole(userId, role) {
  const user = await clerkRequest(`/users/${encodeURIComponent(userId)}/metadata`, {
    method: 'PATCH',
    body: JSON.stringify({ public_metadata: { role } })
  });
  cache.delete(userId);
  return user;
}

