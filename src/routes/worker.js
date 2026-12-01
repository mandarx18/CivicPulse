import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, AppError } from '../lib/errors.js';
import { distanceMeters } from '../lib/geo.js';
import { verifyResolution } from '../lib/gemini.js';
import {
  consumeOrVerifyAnalysisDraft,
  createAnalysisDraft,
  createSignedAnalysisDraft,
} from '../lib/analysisDrafts.js';
import { evaluateResolutionProof } from '../lib/verification.js';
import { resolvePhotoUrl, supabase, unwrap } from '../lib/supabase.js';
import { uploadLiveEvidence } from '../middleware/upload.js';
import { hydrateIssuesAccountability } from '../services/accountability.js';
import { syncUser } from '../services/users.js';
import { config } from '../config.js';
import { randomUUID } from 'node:crypto';

const router = Router();

const motionChallengeSchema = z.object({
  passed: z.boolean().optional(),
  instruction: z.enum(['left', 'right', 'closer', 'farther']).optional(),
  observedDirection: z.string().max(40).optional(),
  depthStatus: z.string().max(40).optional(),
  motionScore: z.number().optional(),
  parallaxVariance: z.number().optional(),
  summary: z.string().max(400).optional(),
});

function parseMotionChallenge(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    const result = motionChallengeSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

router.get('/tasks', asyncRoute(async (req, res) => {
  const worker = await syncUser(req.auth);
  const tasks = unwrap(await supabase.from('tasks').select('*, issue:issues(*, reports(photo_path))').eq('worker_id', worker.id).in('status', ['assigned', 'in_progress']).order('assigned_at'), 'Could not load tasks');
  const hydratedIssues = await hydrateIssuesAccountability(tasks.map((task) => task.issue));
  const result = await Promise.all(tasks.map(async (task, index) => {
    const issue = hydratedIssues[index];
    const beforePath = task.issue?.reports?.find((report) => report?.photo_path)?.photo_path;
    const beforeFallbackUrl = beforePath && issue?.id ? `/api/share/issue/${issue.id}/image` : null;
    return {
      ...task,
      issue,
      beforePhotoUrl: await resolvePhotoUrl(beforePath, beforeFallbackUrl),
      beforePhotoFallbackUrl: beforeFallbackUrl,
    };
  }));
  res.json(result);
}));

router.post('/tasks/:id/start', asyncRoute(async (req, res) => {
  const worker = await syncUser(req.auth);
  const task = unwrap(await supabase.from('tasks').update({ status: 'in_progress' }).eq('id', req.params.id).eq('worker_id', worker.id).eq('status', 'assigned').select().maybeSingle(), 'Could not start task');
  if (!task) throw new AppError(404, 'Assigned task not found');
  res.json(task);
}));

async function loadActiveWorkerTaskWithBefore(taskId, workerId) {
  const task = unwrap(
    await supabase
      .from('tasks')
      .select('*, issue:issues(*, reports(photo_path))')
      .eq('id', taskId)
      .eq('worker_id', workerId)
      .in('status', ['assigned', 'in_progress'])
      .maybeSingle(),
    'Could not load task'
  );
  if (!task) throw new AppError(404, 'Active task not found');
  const beforePath = task.issue.reports?.find((report) => report?.photo_path)?.photo_path;
  if (!beforePath) throw new AppError(409, 'Issue has no before photo');
  const before = unwrap(
    await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).download(beforePath),
    'Could not load before photo'
  );
  const beforeFile = {
    buffer: Buffer.from(await before.arrayBuffer()),
    mimetype: before.type || 'image/jpeg',
  };
  return { task, beforeFile };
}

router.post('/tasks/:id/analyze-proof', uploadLiveEvidence, asyncRoute(async (req, res) => {
  if (!req.file) throw new AppError(400, 'After photo is required');
  const input = z.object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  }).parse(req.body || {});
  const motionChallenge = parseMotionChallenge(req.body?.motionChallenge);
  const worker = await syncUser(req.auth);
  const { task, beforeFile } = await loadActiveWorkerTaskWithBefore(req.params.id, worker.id);
  const ai = await verifyResolution(beforeFile, req.file, {
    sequenceFiles: req.sequenceFiles,
    instruction: motionChallenge?.instruction,
  });
  const draftId = createAnalysisDraft(req.file, ai);
  const draftToken = createSignedAnalysisDraft(req.file, ai, draftId, Date.now(), config.CLERK_SECRET_KEY);
  const hasGps = Number.isFinite(input.lat) && Number.isFinite(input.lng);
  const gpsDistance = hasGps ? distanceMeters(task.issue.lat, task.issue.lng, input.lat, input.lng) : null;
  const outcome = hasGps
    ? evaluateResolutionProof({ ai, gpsDistanceMeters: gpsDistance, motionChallenge })
    : evaluateResolutionProof({ ai, gpsDistanceMeters: 0, motionChallenge });
  res.json({
    draft_id: draftId,
    draft_token: draftToken,
    detected_scene: ai.detectedScene || null,
    same_place: Boolean(ai.samePlace),
    issue_resolved: Boolean(ai.issueResolved),
    confidence: ai.confidence,
    reason: outcome.reason,
    gps_distance_m: gpsDistance !== null ? Math.round(gpsDistance) : null,
    predicted_status: outcome.uiStatus,
    mismatch_type: outcome.mismatchType,
    motion_geometry_valid: outcome.mismatchType !== 'scene_liveness',
    motion_geometry_reason: ai.motionGeometryReason || motionChallenge?.summary || null,
    ai_available: true,
  });
}));

router.post('/tasks/:id/verify', uploadLiveEvidence, asyncRoute(async (req, res) => {
  if (!req.file) throw new AppError(400, 'After photo is required');
  const input = z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    draftId: z.string().uuid().optional(),
    draftToken: z.string().max(4096).optional(),
  }).parse(req.body);
  const motionChallenge = parseMotionChallenge(req.body?.motionChallenge);
  const worker = await syncUser(req.auth);
  const { task, beforeFile } = await loadActiveWorkerTaskWithBefore(req.params.id, worker.id);
  if (task.issue.status !== 'pending_verify') {
    unwrap(await supabase.from('issues').update({ status: 'pending_verify', updated_at: new Date().toISOString() }).eq('id', task.issue_id), 'Could not queue verification');
    await supabase.from('status_history').insert({ issue_id: task.issue_id, changed_by: worker.id, from_status: task.issue.status, to_status: 'pending_verify', note: 'Worker submitted after-photo for AI verification' });
  }
  const cachedAi = input.draftId
    ? consumeOrVerifyAnalysisDraft(input.draftId, input.draftToken, req.file, Date.now(), config.CLERK_SECRET_KEY)
    : null;
  const ai = cachedAi || (await verifyResolution(beforeFile, req.file, {
    sequenceFiles: req.sequenceFiles,
    instruction: motionChallenge?.instruction,
  }));
  const gpsDistance = distanceMeters(task.issue.lat, task.issue.lng, input.lat, input.lng);
  const outcome = evaluateResolutionProof({ ai, gpsDistanceMeters: gpsDistance, motionChallenge });
  const verdict = outcome.verdict;
  const status = outcome.issueStatus;
  const extension = req.file.mimetype.split('/')[1].replace('jpeg', 'jpg');
  const afterPath = `after/${task.id}/${randomUUID()}.${extension}`;
  unwrap(await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).upload(afterPath, req.file.buffer, { contentType: req.file.mimetype }), 'Could not upload after photo');
  const verification = unwrap(await supabase.from('verifications').insert({ task_id: task.id, issue_id: task.issue_id, after_photo_path: afterPath, after_lat: input.lat, after_lng: input.lng, gps_distance_m: gpsDistance, same_place: ai.samePlace, issue_resolved: ai.issueResolved, confidence: ai.confidence, verdict, reason: outcome.reason }).select().single(), 'Could not save verification');
  unwrap(await supabase.from('issues').update({ status, needs_review: status === 'reopened', updated_at: new Date().toISOString() }).eq('id', task.issue_id), 'Could not update issue status');
  unwrap(await supabase.from('tasks').update({ status: outcome.taskStatus, completed_at: new Date().toISOString() }).eq('id', task.id), 'Could not finish task');
  await supabase.from('status_history').insert({ issue_id: task.issue_id, changed_by: worker.id, from_status: 'pending_verify', to_status: status, note: `${verdict}: ${outcome.reason}` });
  const afterFallbackUrl = `/api/share/issue/${task.issue_id}/after-image`;
  res.status(201).json({
    ...verification,
    status,
    uiStatus: outcome.uiStatus,
    mismatchType: outcome.mismatchType,
    detected_scene: outcome.detectedScene,
    afterPhotoUrl: await resolvePhotoUrl(afterPath, afterFallbackUrl),
    afterPhotoFallbackUrl: afterFallbackUrl,
  });
}));

export default router;

