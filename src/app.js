import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rateLimit } from 'express-rate-limit';
import { ZodError } from 'zod';
import { config, isAllowedOrigin } from './config.js';
import { AppError } from './lib/errors.js';
import { requireAuth, allowRoles } from './middleware/auth.js';
import reportsRouter from './routes/reports.js';
import adminRouter from './routes/admin.js';
import workerRouter from './routes/worker.js';
import issuesRouter from './routes/issues.js';
import shareRouter from './routes/share.js';
import { syncUser } from './services/users.js';
import { asyncRoute } from './lib/errors.js';
import { flagOverdueIssues } from './jobs/overdueIssuesJob.js';

export const app = express();
const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontendDirectory = path.join(rootDirectory, 'frontend', 'dist');
const frontendIndexPath = path.join(frontendDirectory, 'index.html');
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback(new AppError(403, 'Origin not allowed'));
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }));

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'civicpulse-api' }));
app.get('/api/cron/overdue', asyncRoute(async (req, res) => {
  if (!config.CRON_SECRET || req.headers.authorization !== `Bearer ${config.CRON_SECRET}`) {
    throw new AppError(401, 'Unauthorized cron request');
  }
  const updated = await flagOverdueIssues();
  res.json({ ok: true, updated });
}));
app.get('/api/me', requireAuth, asyncRoute(async (req, res) => {
  const user = await syncUser(req.auth);
  res.json({ id: user.id, clerkUserId: user.clerk_user_id, role: user.role, name: user.name, ward: user.ward });
}));
app.use('/api/reports', reportsRouter);
app.use('/api/admin', requireAuth, allowRoles('admin'), adminRouter);
app.use('/api/worker', requireAuth, allowRoles('worker'), workerRouter);
app.use('/api', issuesRouter);
app.use('/share', shareRouter);
app.use('/api/share', shareRouter);

app.use('/api', (_req, _res, next) => next(new AppError(404, 'API route not found')));
if (fs.existsSync(frontendDirectory)) {
  app.use(express.static(frontendDirectory));
}
app.use((_req, res, next) => {
  if (fs.existsSync(frontendIndexPath)) {
    return res.sendFile(frontendIndexPath);
  }
  return next(new AppError(404, 'Route not found'));
});
app.use((error, _req, res, _next) => {
  const status = error instanceof ZodError ? 400 : (error.status || 500);
  const message = error instanceof ZodError ? 'Invalid request data' : error.message;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: message, details: error instanceof ZodError ? error.issues : (config.isProduction ? undefined : error.details) });
});

