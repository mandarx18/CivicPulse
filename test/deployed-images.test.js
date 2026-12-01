import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { ZodError } from 'zod';
import { restoreVercelUrl } from '../api/index.js';
import { buildAllowedOrigins } from '../src/config.js';
import { createShareRouter } from '../src/routes/share.js';

test('buildAllowedOrigins normalizes frontend and Vercel preview/production origins', () => {
  const origins = buildAllowedOrigins({
    frontendOrigin: 'https://civicpulses.vercel.app/',
    authorizedPartiesRaw: 'http://localhost:5173, https://civicpulses.vercel.app',
    vercelOrigins: [
      'civicpulses.vercel.app',
      'civicpulses-git-main-team.vercel.app',
      undefined,
    ],
  });

  assert.deepEqual(origins, [
    'http://localhost:5173',
    'https://civicpulses.vercel.app',
    'https://civicpulses-git-main-team.vercel.app',
  ]);
});

test('restoreVercelUrl preserves multi-segment Vercel rewrite paths and query strings', () => {
  assert.equal(
    restoreVercelUrl('/api/index.js?__vercel_path=/api/admin/issues&status=new&category=pothole'),
    '/api/admin/issues?status=new&category=pothole'
  );
  assert.equal(
    restoreVercelUrl('/api/index.js?__vercel_path=/api/reports/mine'),
    '/api/reports/mine'
  );
  assert.equal(
    restoreVercelUrl('/api/index.js?__vercel_path=/share/issue/11111111-1111-4111-8111-111111111111/image&v=2'),
    '/share/issue/11111111-1111-4111-8111-111111111111/image?v=2'
  );
  assert.equal(
    restoreVercelUrl('/api/health'),
    '/api/health'
  );
});

test('share image proxy routes stream report before-photos and verification after-photos cleanly', async () => {
  const issueId = '11111111-1111-4111-8111-111111111111';
  const reportId = '22222222-2222-4222-8222-222222222222';
  const missingId = '33333333-3333-4333-8333-333333333333';

  const shareRouter = createShareRouter({
    getIssueWithPhoto: async () => null,
    getAfterPhotoPath: async (id) => (id === issueId ? 'after/task-1/proof.jpg' : null),
    getReportPhotoPath: async (id) => (id === reportId ? 'before/report-1.png' : null),
    downloadPhotoBuffer: async (photoPath) => ({
      buffer: Buffer.from(`bytes:${photoPath}`),
      contentType: photoPath.endsWith('.png') ? 'image/png' : 'image/jpeg',
    }),
  });

  const app = express();
  app.use('/api/share', shareRouter);
  app.use((err, _req, res, _next) => {
    const status = err instanceof ZodError ? 400 : (err.status || 500);
    res.status(status).json({ error: err.message });
  });

  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const afterRes = await fetch(`${base}/api/share/issue/${issueId}/after-image`);
    assert.equal(afterRes.status, 200);
    assert.equal(afterRes.headers.get('content-type'), 'image/jpeg');
    assert.equal(await afterRes.text(), 'bytes:after/task-1/proof.jpg');

    const reportRes = await fetch(`${base}/api/share/report/${reportId}/image`);
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.headers.get('content-type'), 'image/png');
    assert.equal(await reportRes.text(), 'bytes:before/report-1.png');

    const missingRes = await fetch(`${base}/api/share/report/${missingId}/image`);
    assert.equal(missingRes.status, 404);

    const badRes = await fetch(`${base}/api/share/issue/not-a-uuid/after-image`);
    assert.equal(badRes.status, 400);
  } finally {
    server.close();
  }
});
