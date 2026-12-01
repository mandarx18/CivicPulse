import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
    return config.PUBLIC_BASE_URL.replace(/\/+$/, '');
  }
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || req.protocol || 'http';
  const host = (req.get('host') || `localhost:${config.PORT}`).replace(/[\r\n\0]/g, '');
  return (sanitizeUrl(`${protocol}://${host}`) || `http://localhost:${config.PORT}`).replace(/\/+$/, '');
}

const routerIssueIdSchema = z.string().uuid('Invalid issue ID');
const DEFAULT_INCHARGE_PHOTO_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../assets/default-incharge.jpg'
);

function sendDefaultInchargePhoto(res) {
  if (!fs.existsSync(DEFAULT_INCHARGE_PHOTO_PATH)) {
    throw new AppError(404, 'Ward in-charge photo not found');
  }
  res.set({
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  });
  return res.sendFile(DEFAULT_INCHARGE_PHOTO_PATH);
}

export function createShareRouter({
  getIssueWithPhoto,
  getAfterPhotoPath,
  getReportPhotoPath,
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

  const fetchAfterPhotoPath = getAfterPhotoPath || (async (issueId) => {
    const verification = unwrap(
      await supabase
        .from('verifications')
        .select('after_photo_path')
        .eq('issue_id', issueId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      'Could not load verification photo'
    );
    return verification?.after_photo_path || null;
  });

  const fetchReportPhotoPath = getReportPhotoPath || (async (reportId) => {
    const report = unwrap(
      await supabase
        .from('reports')
        .select('photo_path')
        .eq('id', reportId)
        .maybeSingle(),
      'Could not load report photo'
    );
    return report?.photo_path || null;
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

  async function sendStorageImage(res, photoPath, filename = null) {
    const { buffer, contentType } = await fetchPhotoBytes(photoPath);
    const headers = {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    };
    if (filename) {
      headers['Content-Disposition'] = `inline; filename="${filename}"`;
    }
    res.set(headers);
    return res.send(buffer);
  }

  router.get('/ward/default-photo', sharePageLimiter, (_req, res) => {
    return sendDefaultInchargePhoto(res);
  });

  router.get('/ward/:id/photo', sharePageLimiter, asyncRoute(async (req, res) => {
    const idParsed = routerIssueIdSchema.safeParse(req.params.id);
    if (!idParsed.success) throw new AppError(400, 'Invalid ward ID');

    const ward = unwrap(
      await supabase.from('wards').select('*').eq('id', idParsed.data).maybeSingle(),
      'Could not load ward'
    );
    if (!ward) throw new AppError(404, 'Ward not found');

    if (ward.incharge_photo_path) {
      return sendStorageImage(res, ward.incharge_photo_path);
    }

    if (String(ward.incharge_name || '').trim().toLowerCase() === 'meera nair') {
      return sendDefaultInchargePhoto(res);
    }

    throw new AppError(404, 'Ward in-charge photo not found');
  }));

  router.get('/issue/:id/incharge-photo', sharePageLimiter, asyncRoute(async (req, res) => {
    const idParsed = routerIssueIdSchema.safeParse(req.params.id);
    if (!idParsed.success) throw new AppError(400, 'Invalid issue ID');

    const issue = unwrap(
      await supabase.from('issues').select('*').eq('id', idParsed.data).maybeSingle(),
      'Could not load issue'
    );
    if (!issue) throw new AppError(404, 'Issue not found');

    let ward = null;
    if (issue.ward_id) {
      const wardLookup = await supabase.from('wards').select('*').eq('id', issue.ward_id).maybeSingle();
      if (!wardLookup.error) ward = wardLookup.data;
    }

    const photoPath = issue.ward_incharge_photo_path || ward?.incharge_photo_path;
    if (photoPath) {
      return sendStorageImage(res, photoPath);
    }

    const inchargeName = String(ward?.incharge_name || issue.ward_incharge || '').trim().toLowerCase();
    if (inchargeName === 'meera nair') {
      return sendDefaultInchargePhoto(res);
    }

    throw new AppError(404, 'Ward in-charge photo not found');
  }));

  router.get('/issue/:id/image', sharePageLimiter, asyncRoute(async (req, res) => {
    const idParsed = issueIdSchema.safeParse(req.params.id);
    if (!idParsed.success) throw new AppError(400, 'Invalid issue ID');

    const issue = await fetchIssue(idParsed.data);
    if (!issue) throw new AppError(404, 'Issue not found');

    const photoPath = issue.reports?.find((r) => r?.photo_path)?.photo_path || issue.before_photo_path;
    if (!photoPath) throw new AppError(404, 'Issue photo not found');

    return sendStorageImage(res, photoPath, `civicpulse-issue-${issue.id}.jpg`);
  }));

  router.get('/issue/:id/after-image', sharePageLimiter, asyncRoute(async (req, res) => {
    const idParsed = issueIdSchema.safeParse(req.params.id);
    if (!idParsed.success) throw new AppError(400, 'Invalid issue ID');

    const photoPath = await fetchAfterPhotoPath(idParsed.data);
    if (!photoPath) throw new AppError(404, 'Verification photo not found');

    return sendStorageImage(res, photoPath, `civicpulse-after-${idParsed.data}.jpg`);
  }));

  router.get('/report/:id/image', sharePageLimiter, asyncRoute(async (req, res) => {
    const idParsed = issueIdSchema.safeParse(req.params.id);
    if (!idParsed.success) throw new AppError(400, 'Invalid report ID');

    const photoPath = await fetchReportPhotoPath(idParsed.data);
    if (!photoPath) throw new AppError(404, 'Report photo not found');

    return sendStorageImage(res, photoPath, `civicpulse-report-${idParsed.data}.jpg`);
  }));

  router.get('/issue/:id', sharePageLimiter, asyncRoute(async (req, res) => {
    const idParsed = issueIdSchema.safeParse(req.params.id);
    if (!idParsed.success) throw new AppError(400, 'Invalid issue ID');

    const issue = await fetchIssue(idParsed.data);
    if (!issue) throw new AppError(404, 'Issue not found');

    const baseUrl = resolvePublicBaseUrl(req);
    const shareUrl = `${baseUrl}/share/issue/${issue.id}`;
    const redirectUrl = `${baseUrl}/issues/${issue.id}`;
    const photoPath = issue.reports?.[0]?.photo_path || issue.before_photo_path;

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
