import { app } from '../src/app.js';

/**
 * Restores the original request path and query string when Vercel rewrites
 * `/api/*` or `/share/*` traffic to `/api/index.js?__vercel_path=...`.
 */
export function restoreVercelUrl(reqUrl = '/') {
  const parsed = new URL(reqUrl, 'http://localhost');
  const targetPath = parsed.searchParams.get('__vercel_path');
  if (!targetPath) return reqUrl;

  parsed.searchParams.delete('__vercel_path');
  const safePath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  const query = parsed.searchParams.toString();
  return query ? `${safePath}?${query}` : safePath;
}

export default function handler(req, res) {
  req.url = restoreVercelUrl(req.url);
  return app(req, res);
}
