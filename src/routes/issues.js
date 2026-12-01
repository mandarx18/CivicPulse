import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { asyncRoute, AppError } from '../lib/errors.js';
import { loadAccountabilityTemplates } from '../lib/accountability.js';
import { supabase, unwrap } from '../lib/supabase.js';

const router = Router();

const issueIdSchema = z.string().uuid('Invalid issue ID');
const shareInputSchema = z.object({
  platform: z.enum(['x', 'facebook', 'whatsapp', 'instagram', 'linkedin', 'copy_link']),
});

const shareTrackLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many share requests. Please try again later.' },
});

router.get('/accountability/templates', (_req, res) => {
  res.json(loadAccountabilityTemplates());
});

router.post('/issues/:id/share', shareTrackLimiter, asyncRoute(async (req, res) => {
  const idParsed = issueIdSchema.safeParse(req.params.id);
  if (!idParsed.success) throw new AppError(400, 'Invalid issue ID');

  const { platform } = shareInputSchema.parse(req.body);
  const issueLookup = await supabase
    .from('issues')
    .select('id, accountability_share_count')
    .eq('id', idParsed.data)
    .maybeSingle();

  if (issueLookup.error?.code === '42703') {
    const basicIssue = unwrap(
      await supabase.from('issues').select('id').eq('id', idParsed.data).maybeSingle(),
      'Could not load issue'
    );
    if (!basicIssue) throw new AppError(404, 'Issue not found');
    return res.status(201).json({
      id: basicIssue.id,
      platform,
      accountabilityShareCount: 1,
      persisted: false,
    });
  }

  const issue = unwrap(issueLookup, 'Could not load issue');
  if (!issue) throw new AppError(404, 'Issue not found');

  const nextCount = Math.max(0, Number(issue.accountability_share_count || 0)) + 1;
  const updated = unwrap(
    await supabase
      .from('issues')
      .update({ accountability_share_count: nextCount })
      .eq('id', issue.id)
      .select('id, accountability_share_count')
      .single(),
    'Could not record share'
  );

  res.status(201).json({
    id: updated.id,
    platform,
    accountabilityShareCount: updated.accountability_share_count,
    persisted: true,
  });
}));

export default router;
