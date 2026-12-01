import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { ZodError } from 'zod';
import {
  computeOverdueStatus,
  enrichIssueAccountability,
  escapeHtml,
  renderAccountabilityTemplate,
  sanitizeUrl,
} from '../src/lib/accountability.js';
import { createShareRouter } from '../src/routes/share.js';

const NOW = new Date('2026-12-05T12:00:00.000Z');

test('computeOverdueStatus marks unresolved issues >= threshold days as overdue', () => {
  const oneDayOld = {
    status: 'new',
    created_at: new Date(NOW.getTime() - 25 * 3600_000).toISOString(),
  };
  assert.deepEqual(computeOverdueStatus(oneDayOld, 2, NOW), {
    isOverdue: false,
    daysPending: 1,
    overdueSince: null,
  });

  const threeDaysOld = {
    status: 'assigned',
    created_at: new Date(NOW.getTime() - 72 * 3600_000).toISOString(),
  };
  const overdueResult = computeOverdueStatus(threeDaysOld, 2, NOW);
  assert.equal(overdueResult.isOverdue, true);
  assert.equal(overdueResult.daysPending, 3);
  assert.ok(overdueResult.overdueSince);

  const resolvedOld = {
    status: 'closed',
    created_at: new Date(NOW.getTime() - 10 * 86_400_000).toISOString(),
  };
  assert.equal(computeOverdueStatus(resolvedOld, 2, NOW).isOverdue, false);
});

test('enrichIssueAccountability renders multilingual templates and handles missing in-charge gracefully', () => {
  const issueWithWardJoin = {
    status: 'assigned',
    created_at: new Date(NOW.getTime() - 4 * 86_400_000).toISOString(),
    accountability_share_count: 3,
    ward: {
      ward_name_or_number: 'Ward 14 — Central Market',
      incharge_name: 'Meera Nair',
      incharge_designation: 'Assistant Municipal Engineer',
    },
  };

  const enriched = enrichIssueAccountability(issueWithWardJoin, { thresholdDays: 2, now: NOW });
  assert.equal(enriched.isOverdue, true);
  assert.equal(enriched.daysPending, 4);
  assert.equal(enriched.accountabilityShareCount, 3);
  assert.match(
    enriched.accountability.languages.en.message,
    /pending for 4 days in Ward 14 — Central Market\. Meera Nair, Assistant Municipal Engineer, is accountable/
  );
  assert.match(
    enriched.accountability.languages.en.socialCaption,
    /Meera Nair \(Ward 14 — Central Market\) is responsible.*4 days.*#FixOurWard/
  );
  assert.ok(enriched.accountability.languages.kn.message.includes('Ward 14 — Central Market'));
  assert.ok(enriched.accountability.languages.hi.message.includes('Meera Nair'));

  const issueWithoutIncharge = {
    status: 'new',
    created_at: new Date(NOW.getTime() - 3 * 86_400_000).toISOString(),
    ward_name_or_number: 'Ward 7',
    ward_incharge: null,
  };
  const fallback = enrichIssueAccountability(issueWithoutIncharge, { thresholdDays: 2, now: NOW });
  assert.equal(fallback.isOverdue, true);
  assert.equal(fallback.accountability.inchargeName, null);
  assert.match(fallback.accountability.languages.en.message, /Ward 7/);
  assert.doesNotMatch(fallback.accountability.languages.en.message, /undefined|null/i);
});

test('escapeHtml, sanitizeUrl, and renderAccountabilityTemplate neutralize unsafe input', () => {
  assert.equal(
    escapeHtml('<script>alert("x")</script>'),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;&#x2F;script&gt;'
  );
  assert.equal(sanitizeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeUrl('//evil.example/phish'), '');
  assert.equal(
    sanitizeUrl('https://example.com/photo.jpg\r\nX-Injected: 1'),
    'https://example.com/photo.jpgX-Injected:%201'
  );
  assert.equal(
    renderAccountabilityTemplate('Ward {wardName} ({daysPending}d)', {
      wardName: '14\r\nInjected',
      daysPending: '3',
    }),
    'Ward 14 Injected (3d)'
  );
});

test('GET /share/issue/:id serves escaped OG/Twitter meta tags, redirects humans, and serves image', async () => {
  const issueId = '11111111-1111-4111-8111-111111111111';
  const fakeIssue = {
    id: issueId,
    category: 'pothole',
    status: 'assigned',
    created_at: new Date(NOW.getTime() - 3 * 86_400_000).toISOString(),
    ward_name_or_number: 'Ward 14 <script>alert(1)</script>',
    ward_incharge: 'Meera Nair',
    reports: [{ photo_path: 'before/test.jpg', description: 'Deep pothole' }],
    ...enrichIssueAccountability(
      {
        status: 'assigned',
        created_at: new Date(NOW.getTime() - 3 * 86_400_000).toISOString(),
        ward_name_or_number: 'Ward 14 <script>alert(1)</script>',
        ward_incharge: 'Meera Nair',
      },
      { thresholdDays: 2, now: NOW }
    ),
  };

  const shareRouter = createShareRouter({
    getIssueWithPhoto: async (id) => (id === issueId ? fakeIssue : null),
    signPhoto: async () => 'https://cdn.example.com/signed/test.jpg',
    downloadPhotoBuffer: async () => ({
      buffer: Buffer.from('fake-jpeg-bytes'),
      contentType: 'image/jpeg',
    }),
  });

  const app = express();
  app.use('/share', shareRouter);
  app.use((err, _req, res, _next) => {
    const status = err instanceof ZodError ? 400 : (err.status || 500);
    res.status(status).json({ error: err.message });
  });

  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Invalid UUID returns 400
    const badRes = await fetch(`${base}/share/issue/not-a-uuid`);
    assert.equal(badRes.status, 400);

    // Crawler receives OG + Twitter meta tags without redirect and with escaped HTML
    const botRes = await fetch(`${base}/share/issue/${issueId}`, {
      headers: { 'User-Agent': 'Twitterbot/1.0' },
    });
    assert.equal(botRes.status, 200);
    const botHtml = await botRes.text();
    assert.match(botHtml, /<meta property="og:title" content="[^"]*Ward 14 &lt;script&gt;alert\(1\)&lt;&#x2F;script&gt;"/);
    assert.match(botHtml, /<meta property="og:description" content="[^"]*Meera Nair/);
    assert.match(botHtml, /<meta property="og:image" content="https:&#x2F;&#x2F;cdn\.example\.com&#x2F;signed&#x2F;test\.jpg"/);
    assert.match(botHtml, /<meta name="twitter:card" content="summary_large_image"/);
    assert.doesNotMatch(botHtml, /http-equiv="refresh"/);
    assert.doesNotMatch(botHtml, /<script>/);

    // Human browser receives meta-refresh redirect to /issues/:id
    const browserRes = await fetch(`${base}/share/issue/${issueId}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    assert.equal(browserRes.status, 200);
    const browserHtml = await browserRes.text();
    assert.match(browserHtml, /<meta http-equiv="refresh" content="0;url=[^"]*&#x2F;issues&#x2F;11111111-1111-4111-8111-111111111111"/);

    // Image endpoint streams issue photo bytes
    const imgRes = await fetch(`${base}/share/issue/${issueId}/image`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/jpeg');
    assert.equal(await imgRes.text(), 'fake-jpeg-bytes');
  } finally {
    server.close();
  }
});
