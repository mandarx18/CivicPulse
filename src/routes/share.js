import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { asyncRoute, AppError } from '../lib/errors.js';
import {
  isSocialCrawler,
  renderShareIssueHtml,
  sanitizeUrl,
} from '../lib/accountability.js';
import { signedPhotoUrl, supabase, unwrap } from '../lib/supabase.js';
import { hydrateIssueAccountability } from '../services/accountability.js';

const issueIdSchema = z.string().uuid('Invalid issue ID');

const sharePageLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many share preview requests. Please try again later.' },
});

const CATEGORY_LABELS = {
  garbage_overflow: 'Overflowing Garbage Bin',
  illegal_dumping: 'Illegal Dumping',
  pothole: 'Road Pothole Hazard',
  waterlogging: 'Waterlogging & Drain Blockage',
  streetlight: 'Streetlight Outage',
  road_damage: 'Road Surface Damage',
  sewage: 'Sewage Overflow',
  other: 'Civic Infrastructure Issue',
};

function resolvePublicBaseUrl(req) {
  if (config.PUBLIC_BASE_URL) {
    return config.PUBLIC_BASE_URL.replace(/\/$/, '');
  }
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || req.protocol || 'http';
  const host = (req.get('host') || `localhost:${config.PORT}`).replace(/[\r\n\0]/g, '');
  return sanitizeUrl(`${protocol}://${host}`) || `http://localhost:${config.PORT}`;
}

export function createShareRouter({
  getIssueWithPhoto,
  downloadPhotoBuffer,
  signPhoto,
} = {}) {
  const router = Router();
  const fetchIssue = getIssueWithPhoto || (async (issueId) => {
    const issue = unwrap(
      await supabase
        .from('issues')
        .select('*, reports(photo_path, description, created_at)')
        .eq('id', issueId)
        .maybeSingle(),
      'Could not load issue'
    );
    if (!issue) return null;
    return hydrateIssueAccountability(issue);
  });

  const getSignedUrl = signPhoto || ((photoPath) => signedPhotoUrl(photoPath, 604_800));

  const fetchPhotoBytes = downloadPhotoBuffer || (async (photoPath) => {
    const blob = unwrap(
      await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).download(photoPath),
      'Could not load issue photo'
    );
    return {
      buffer: Buffer.from(await blob.arrayBuffer()),
      contentType: blob.type || 'image/jpeg',
    };
  });

  router.get('/issue/:id/image', sharePageLimiter, asyncRoute(async (req, res) => {
    const idParsed = issueIdSchema.safeParse(req.params.id);
    if (!idParsed.success) throw new AppError(400, 'Invalid issue ID');

    const issue = await fetchIssue(idParsed.data);
    if (!issue) throw new AppError(404, 'Issue not found');

    const photoPath = issue.reports?.[0]?.photo_path;
    if (!photoPath) throw new AppError(404, 'Issue photo not found');

    const { buffer, contentType } = await fetchPhotoBytes(photoPath);
    res.set({
      'Content-Type': contentType,
      'Content-Disposition': `inline; filename="civicpulse-issue-${issue.id}.jpg"`,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(buffer);
  }));

  router.get('/issue/:id', sharePageLimiter, asyncRoute(async (req, res) => {
    const idParsed = issueIdSchema.safeParse(req.params.id);
    if (!idParsed.success) throw new AppError(400, 'Invalid issue ID');

    const issue = await fetchIssue(idParsed.data);
    if (!issue) throw new AppError(404, 'Issue not found');

    const baseUrl = resolvePublicBaseUrl(req);
    const shareUrl = `${baseUrl}/share/issue/${issue.id}`;
    const redirectUrl = `${baseUrl}/issues/${issue.id}`;
    const photoPath = issue.reports?.[0]?.photo_path;

    let imageUrl = '';
    if (photoPath) {
      imageUrl = (await getSignedUrl(photoPath)) || `${baseUrl}/share/issue/${issue.id}/image`;
    } else if (issue.imageUrl) {
      imageUrl = issue.imageUrl;
    }

    const categoryLabel = CATEGORY_LABELS[issue.category] || 'Civic Infrastructure Issue';
    const wardLabel = issue.accountability?.wardName || issue.ward_name_or_number || 'Assigned Ward';
    const title = issue.isOverdue
      ? `Overdue (${issue.daysPending}d): ${categoryLabel} — ${wardLabel}`
      : `${categoryLabel} — ${wardLabel}`;
    const defaultEn = issue.accountability?.languages?.en;
    const description =
      defaultEn?.message ||
      issue.reports?.[0]?.description ||
      issue.ai_reason ||
      `${categoryLabel} reported in ${wardLabel}.`;

    const html = renderShareIssueHtml({
      title,
      description,
      shareUrl,
      imageUrl,
      redirectUrl,
      isBot: isSocialCrawler(req.get('user-agent')) || req.query.preview === '1',
    });

    res.set({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    });
    res.send(html);
  }));

  return router;
}

export default createShareRouter();
