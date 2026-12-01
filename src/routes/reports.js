import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, AppError } from '../lib/errors.js';
import { distanceMeters, priorityScore } from '../lib/geo.js';
import {
  classifyImage,
  isFlatDepthDetected,
  isFlatDepthSuspect,
  isMotionGeometryRejected,
  isScreenReplayDetected,
  isScreenReplaySuspect,
  isValidCivicClassification,
} from '../lib/gemini.js';
import {
  consumeOrVerifyAnalysisDraft,
  createAnalysisDraft,
  createSignedAnalysisDraft,
} from '../lib/analysisDrafts.js';
import { resolvePhotoUrl, supabase, unwrap } from '../lib/supabase.js';
import { optionalAuth, requireAuth, allowRoles } from '../middleware/auth.js';
import { uploadLiveEvidence } from '../middleware/upload.js';
import { hydrateIssueAccountability, hydrateIssuesAccountability } from '../services/accountability.js';
import { syncUser } from '../services/users.js';
import { config } from '../config.js';

const router = Router();
const reportInput = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  description: z.string().trim().max(1000).optional().default(''),
  deviceHash: z.string().trim().min(8).max(128),
  gpsAccuracy: z.coerce.number().min(0).max(100000).optional(),
  category: z.enum(['garbage_overflow', 'illegal_dumping', 'pothole', 'waterlogging', 'streetlight', 'road_damage', 'sewage', 'other']).optional(),
  draftId: z.string().uuid().optional(),
  draftToken: z.string().max(4096).optional()
});

const analyzeInput = reportInput.pick({ lat: true, lng: true, description: true });

const lightChallengeSchema = z.object({
  supported: z.boolean().optional(),
  method: z.enum(['torch', 'screen-flash', 'none']).optional(),
  glareDetected: z.boolean().optional(),
  suspicionLevel: z.enum(['clear', 'suspect', 'high', 'unsupported']).optional(),
  specularRatio: z.number().min(0).max(1).optional(),
  peakDelta: z.number().min(-255).max(255).optional(),
  flashDurationSec: z.number().min(0).max(30).optional(),
  depthCheck: z
    .object({
      depthCheckSupported: z.boolean().optional(),
      depthStatus: z.enum(['3d-parallax', 'planar-rigid', 'static', 'unsupported']).optional(),
      motionMagnitude: z.number().optional(),
      parallaxVariance: z.number().optional(),
      summary: z.string().max(400).optional(),
    })
    .optional(),
});

const motionChallengeSchema = z.object({
  passed: z.boolean().optional(),
  instruction: z.enum(['left', 'right', 'closer', 'farther']).optional(),
  observedDirection: z.string().max(40).optional(),
  depthStatus: z.string().max(40).optional(),
  motionScore: z.number().optional(),
  parallaxVariance: z.number().optional(),
  summary: z.string().max(400).optional(),
});

function parseJsonSchema(raw, schema) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

async function nearbyIssues(lat, lng, category) {
  const delta = 0.001;
  const candidates = unwrap(await supabase.from('issues').select('*')
    .eq('category', category).in('status', ['new', 'assigned', 'pending_verify', 'reopened'])
    .gte('lat', lat - delta).lte('lat', lat + delta)
    .gte('lng', lng - delta).lte('lng', lng + delta), 'Could not check duplicates');
  return candidates
    .map((item) => ({ ...item, distance_m: distanceMeters(lat, lng, item.lat, item.lng) }))
    .filter((item) => item.distance_m <= 50)
    .sort((a, b) => a.distance_m - b.distance_m);
}

async function uploadPhoto(file, folder) {
  const extension = file.mimetype.split('/')[1].replace('jpeg', 'jpg');
  const path = `${folder}/${randomUUID()}.${extension}`;
  unwrap(await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).upload(path, file.buffer, { contentType: file.mimetype }), 'Photo upload failed');
  return path;
}

router.post('/analyze', optionalAuth, uploadLiveEvidence, asyncRoute(async (req, res) => {
  if (!req.file) throw new AppError(400, 'Photo is required');
  const input = analyzeInput.parse(req.body);
  const lightChallenge = parseJsonSchema(req.body?.lightChallenge, lightChallengeSchema);
  const motionChallenge = parseJsonSchema(req.body?.motionChallenge, motionChallengeSchema);
  const ai = await classifyImage(req.file, input.description, {
    sequenceFiles: req.sequenceFiles,
    instruction: motionChallenge?.instruction,
  });
  const draftId = createAnalysisDraft(req.file, ai);
  const draftToken = createSignedAnalysisDraft(req.file, ai, draftId, Date.now(), config.CLERK_SECRET_KEY);
  const isCivicIssue = isValidCivicClassification(ai);
  const motionRejected = isMotionGeometryRejected(ai, motionChallenge);
  const isScreenReplayBlocked =
    isScreenReplayDetected(ai) ||
    isFlatDepthDetected(ai) ||
    motionRejected ||
    lightChallenge?.suspicionLevel === 'high';
  const isScreenReplayWarning =
    !isScreenReplayBlocked &&
    (isScreenReplaySuspect(ai) ||
      isFlatDepthSuspect(ai) ||
      lightChallenge?.suspicionLevel === 'suspect' ||
      lightChallenge?.depthCheck?.depthStatus === 'planar-rigid' ||
      motionChallenge?.depthStatus === 'planar-rigid');
  const candidates =
    isCivicIssue && !isScreenReplayBlocked ? await nearbyIssues(input.lat, input.lng, ai.category) : [];
  res.json({
    draft_id: draftId, draft_token: draftToken, category: ai.category, severity_suggestion: ai.severity,
    confidence: ai.confidence, reason: ai.reason, ai_available: true,
    is_civic_issue: isCivicIssue,
    is_screen_replay: isScreenReplayBlocked,
    screen_replay_warning: isScreenReplayWarning,
    screen_replay_confidence: ai.screenReplayConfidence ?? null,
    replay_reason: ai.replayReason || null,
    is_flat_replay: Boolean(ai.isFlatReplay),
    depth_score: ai.depthScore ?? null,
    depth_layers: ai.depthLayers || null,
    depth_confidence: ai.depthConfidence ?? null,
    depth_analysis: ai.depthAnalysis || null,
    motion_geometry_valid: !motionRejected,
    motion_geometry_reason: ai.motionGeometryReason || motionChallenge?.summary || null,
    observed_direction: ai.observedDirection || motionChallenge?.observedDirection || null,
    liveness_status: isScreenReplayBlocked
      ? 'blocked'
      : isScreenReplayWarning
        ? 'warning'
        : lightChallenge?.supported || motionChallenge?.passed
          ? 'passed'
          : 'unsupported',
    candidates: candidates.map((item) => ({
      incident_id: item.id, category: item.category, distance_m: item.distance_m,
      reporter_count: item.report_count, status: item.status, description: item.ai_reason
    }))
  });
}));

router.post('/', optionalAuth, uploadLiveEvidence, asyncRoute(async (req, res) => {
  if (!req.file) throw new AppError(400, 'Photo is required');
  const input = reportInput.parse(req.body);
  const lightChallenge = parseJsonSchema(req.body?.lightChallenge, lightChallengeSchema);
  const motionChallenge = parseJsonSchema(req.body?.motionChallenge, motionChallengeSchema);
  const recent = unwrap(await supabase.from('reports').select('id').eq('device_hash', input.deviceHash).gte('created_at', new Date(Date.now() - 3_600_000).toISOString()), 'Could not check report limit');
  if (recent.length >= 5) throw new AppError(429, 'Hourly report limit reached');

  const citizen = req.auth ? await syncUser(req.auth) : null;
  let ai;
  if (input.draftId) {
    ai = consumeOrVerifyAnalysisDraft(input.draftId, input.draftToken, req.file, Date.now(), config.CLERK_SECRET_KEY);
    if (!ai) throw new AppError(409, 'Analysis expired or the photo changed. Analyze the photo again before submitting.');
  } else {
    ai = await classifyImage(req.file, input.description, {
      sequenceFiles: req.sequenceFiles,
      instruction: motionChallenge?.instruction,
    });
  }
  if (!isValidCivicClassification(ai)) {
    throw new AppError(
      422,
      ai.reason || 'Photo does not depict a civic infrastructure issue. Capture a valid civic issue photo to submit.'
    );
  }
  if (
    isScreenReplayDetected(ai) ||
    isFlatDepthDetected(ai) ||
    isMotionGeometryRejected(ai, motionChallenge) ||
    lightChallenge?.suspicionLevel === 'high'
  ) {
    throw new AppError(
      422,
      ai.motionGeometryReason ||
        ai.replayReason ||
        ai.depthAnalysis ||
        'Live 3D scene movement, depth consistency, or screen-replay check failed. Capture a genuine live 3D scene video sequence.'
    );
  }
  if (input.category) ai.category = input.category;
  const photoPath = await uploadPhoto(req.file, 'before');
  const ticketToken = randomUUID();
  const candidates = await nearbyIssues(input.lat, input.lng, ai.category);
  const duplicate = candidates[0];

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
      needs_review:
        ai.confidence < 0.7 ||
        isScreenReplaySuspect(ai) ||
        isFlatDepthSuspect(ai) ||
        lightChallenge?.suspicionLevel === 'suspect' ||
        lightChallenge?.depthCheck?.depthStatus === 'planar-rigid',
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

async function latestSignedVerifications(verifications, issueId) {
  const sorted = [...(verifications ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  const latest = sorted.at(-1);
  if (!latest) return [];
  const afterFallbackUrl = latest.after_photo_path && issueId ? `/api/share/issue/${issueId}/after-image` : null;
  return [{
    ...latest,
    afterPhotoUrl: await resolvePhotoUrl(latest.after_photo_path, afterFallbackUrl),
    afterPhotoFallbackUrl: afterFallbackUrl,
    after_photo_path: undefined
  }];
}

router.get('/track/:token', asyncRoute(async (req, res) => {
  const report = unwrap(await supabase.from('reports').select('id, created_at, issues(*, verifications(after_photo_path, verdict, reason, gps_distance_m, created_at))').eq('ticket_token', req.params.token).maybeSingle(), 'Could not load ticket');
  if (!report) throw new AppError(404, 'Ticket not found');
  const hydratedIssue = report.issues ? await hydrateIssueAccountability(report.issues) : report.issues;
  res.json({
    ...report,
    issues: hydratedIssue
      ? { ...hydratedIssue, verifications: await latestSignedVerifications(hydratedIssue.verifications, hydratedIssue.id) }
      : hydratedIssue
  });
}));

router.get('/mine', requireAuth, allowRoles('citizen'), asyncRoute(async (req, res) => {
  const user = await syncUser(req.auth);
  const reports = unwrap(await supabase.from('reports').select('id, ticket_token, description, lat, lng, gps_accuracy, photo_path, created_at, issues(*, verifications(after_photo_path, verdict, reason, confidence, gps_distance_m, created_at))').eq('citizen_id', user.id).order('created_at', { ascending: false }), 'Could not load reports');
  const hydratedIssues = await hydrateIssuesAccountability(reports.map((report) => report.issues));
  res.json(await Promise.all(reports.map(async (report, index) => {
    const hydratedIssue = hydratedIssues[index];
    const photoFallbackUrl = report.photo_path ? `/api/share/report/${report.id}/image` : null;
    return {
      ...report,
      photoUrl: await resolvePhotoUrl(report.photo_path, photoFallbackUrl),
      photoFallbackUrl,
      photo_path: undefined,
      issues: hydratedIssue
        ? { ...hydratedIssue, verifications: await latestSignedVerifications(hydratedIssue.verifications, hydratedIssue.id) }
        : hydratedIssue
    };
  })));
}));

router.post('/:id/feedback', requireAuth, allowRoles('citizen'), asyncRoute(async (req, res) => {
  const input = z.object({ fixed: z.boolean(), comment: z.string().trim().max(500).optional().default('') }).parse(req.body);
  const user = await syncUser(req.auth);
  const report = unwrap(await supabase.from('reports').select('id, issue_id, citizen_id, issues(status)').eq('id', req.params.id).eq('citizen_id', user.id).maybeSingle(), 'Could not load report');
  if (!report) throw new AppError(404, 'Report not found');
  const fromStatus = report.issues.status;
  const toStatus = input.fixed ? fromStatus : 'reopened';
  if (!input.fixed && fromStatus === 'closed') {
    unwrap(await supabase.from('issues').update({ status: 'reopened', updated_at: new Date().toISOString() }).eq('id', report.issue_id), 'Could not reopen issue');
  }
  unwrap(await supabase.from('status_history').insert({
    issue_id: report.issue_id, changed_by: user.id, from_status: fromStatus, to_status: toStatus,
    note: input.fixed ? 'Citizen confirmed the repair' : `Citizen requested review: ${input.comment || 'Issue persists'}`
  }), 'Could not save feedback');
  res.json({ fixed: input.fixed, status: toStatus });
}));

export default router;

