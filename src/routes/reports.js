import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, AppError } from '../lib/errors.js';
import { distanceMeters, priorityScore } from '../lib/geo.js';
import { classifyImage } from '../lib/gemini.js';
import { signedPhotoUrl, supabase, unwrap } from '../lib/supabase.js';
import { optionalAuth, requireAuth, allowRoles } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { syncUser } from '../services/users.js';
import { config } from '../config.js';

const router = Router();
const reportInput = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  description: z.string().trim().max(500).optional().default(''),
  deviceHash: z.string().trim().min(8).max(128),
  gpsAccuracy: z.coerce.number().min(0).max(500).optional()
});

async function uploadPhoto(file, folder) {
  const extension = file.mimetype.split('/')[1].replace('jpeg', 'jpg');
  const path = `${folder}/${randomUUID()}.${extension}`;
  unwrap(await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).upload(path, file.buffer, { contentType: file.mimetype }), 'Photo upload failed');
  return path;
}

router.post('/', optionalAuth, upload.single('photo'), asyncRoute(async (req, res) => {
  if (!req.file) throw new AppError(400, 'Photo is required');
  const input = reportInput.parse(req.body);
  const recent = unwrap(await supabase.from('reports').select('id').eq('device_hash', input.deviceHash).gte('created_at', new Date(Date.now() - 3_600_000).toISOString()), 'Could not check report limit');
  if (recent.length >= 5) throw new AppError(429, 'Hourly report limit reached');

  const citizen = req.auth ? await syncUser(req.auth) : null;
  const ai = await classifyImage(req.file, input.description);
  const photoPath = await uploadPhoto(req.file, 'before');
  const ticketToken = randomUUID();
  const latDelta = 0.001;
  const candidates = unwrap(await supabase.from('issues').select('*')
    .eq('category', ai.category).in('status', ['new', 'assigned', 'pending_verify', 'reopened'])
    .gte('lat', input.lat - latDelta).lte('lat', input.lat + latDelta)
    .gte('lng', input.lng - latDelta).lte('lng', input.lng + latDelta), 'Could not check duplicates');
  const duplicate = candidates.find((item) => distanceMeters(input.lat, input.lng, item.lat, item.lng) <= 50);

  let issue;
  if (duplicate) {
    const count = duplicate.report_count + 1;
    issue = unwrap(await supabase.from('issues').update({
      report_count: count,
      priority_score: priorityScore(duplicate.severity, count, duplicate.created_at),
      updated_at: new Date().toISOString()
    }).eq('id', duplicate.id).select().single(), 'Could not merge report');
  } else {
    issue = unwrap(await supabase.from('issues').insert({
      category: ai.category,
      severity: ai.severity,
      ai_reason: ai.reason,
      ai_confidence: ai.confidence,
      needs_review: ai.confidence < 0.7,
      lat: input.lat,
      lng: input.lng,
      priority_score: priorityScore(ai.severity, 1, new Date())
    }).select().single(), 'Could not create issue');
  }

  const report = unwrap(await supabase.from('reports').insert({
    issue_id: issue.id, citizen_id: citizen?.id ?? null, ticket_token: ticketToken,
    photo_path: photoPath, lat: input.lat, lng: input.lng, description: input.description || null,
    device_hash: input.deviceHash, gps_accuracy: input.gpsAccuracy ?? null
  }).select().single(), 'Could not save report');
  res.status(201).json({ reportId: report.id, issueId: issue.id, ticketToken, merged: Boolean(duplicate), classification: ai, status: issue.status });
}));

router.get('/track/:token', asyncRoute(async (req, res) => {
  const report = unwrap(await supabase.from('reports').select('id, created_at, issues(id, category, severity, status, updated_at, verifications(after_photo_path, verdict, reason, created_at))').eq('ticket_token', req.params.token).maybeSingle(), 'Could not load ticket');
  if (!report) throw new AppError(404, 'Ticket not found');
  const verification = report.issues?.verifications?.at(-1);
  res.json({ ...report, issues: { ...report.issues, verifications: verification ? [{ ...verification, afterPhotoUrl: await signedPhotoUrl(verification.after_photo_path), after_photo_path: undefined }] : [] } });
}));

router.get('/mine', requireAuth, allowRoles('citizen'), asyncRoute(async (req, res) => {
  const user = await syncUser(req.auth);
  const reports = unwrap(await supabase.from('reports').select('id, ticket_token, created_at, issues(id, category, severity, status, updated_at)').eq('citizen_id', user.id).order('created_at', { ascending: false }), 'Could not load reports');
  res.json(reports);
}));

export default router;

