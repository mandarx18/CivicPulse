import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, AppError } from '../lib/errors.js';
import { distanceMeters } from '../lib/geo.js';
import { verifyResolution } from '../lib/gemini.js';
import { signedPhotoUrl, supabase, unwrap } from '../lib/supabase.js';
import { upload } from '../middleware/upload.js';
import { hydrateIssuesAccountability } from '../services/accountability.js';
import { syncUser } from '../services/users.js';
import { config } from '../config.js';
import { randomUUID } from 'node:crypto';

const router = Router();

router.get('/tasks', asyncRoute(async (req, res) => {
  const worker = await syncUser(req.auth);
  const tasks = unwrap(await supabase.from('tasks').select('*, issue:issues(*, reports(photo_path))').eq('worker_id', worker.id).in('status', ['assigned', 'in_progress']).order('assigned_at'), 'Could not load tasks');
  const hydratedIssues = await hydrateIssuesAccountability(tasks.map((task) => task.issue));
  const result = await Promise.all(tasks.map(async (task, index) => ({
    ...task,
    issue: hydratedIssues[index],
    beforePhotoUrl: await signedPhotoUrl(task.issue.reports?.[0]?.photo_path)
  })));
  res.json(result);
}));

router.post('/tasks/:id/start', asyncRoute(async (req, res) => {
  const worker = await syncUser(req.auth);
  const task = unwrap(await supabase.from('tasks').update({ status: 'in_progress' }).eq('id', req.params.id).eq('worker_id', worker.id).eq('status', 'assigned').select().maybeSingle(), 'Could not start task');
  if (!task) throw new AppError(404, 'Assigned task not found');
  res.json(task);
}));

router.post('/tasks/:id/verify', upload.single('photo'), asyncRoute(async (req, res) => {
  if (!req.file) throw new AppError(400, 'After photo is required');
  const input = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) }).parse(req.body);
  const worker = await syncUser(req.auth);
  const task = unwrap(await supabase.from('tasks').select('*, issue:issues(*, reports(photo_path))').eq('id', req.params.id).eq('worker_id', worker.id).in('status', ['assigned', 'in_progress']).maybeSingle(), 'Could not load task');
  if (!task) throw new AppError(404, 'Active task not found');
  const beforePath = task.issue.reports?.[0]?.photo_path;
  if (!beforePath) throw new AppError(409, 'Issue has no before photo');
  const before = unwrap(await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).download(beforePath), 'Could not load before photo');
  const beforeFile = { buffer: Buffer.from(await before.arrayBuffer()), mimetype: before.type || 'image/jpeg' };
  if (task.issue.status !== 'pending_verify') {
    unwrap(await supabase.from('issues').update({ status: 'pending_verify', updated_at: new Date().toISOString() }).eq('id', task.issue_id), 'Could not queue verification');
    await supabase.from('status_history').insert({ issue_id: task.issue_id, changed_by: worker.id, from_status: task.issue.status, to_status: 'pending_verify', note: 'Worker submitted after-photo for AI verification' });
  }
  const ai = await verifyResolution(beforeFile, req.file);
  const gpsDistance = distanceMeters(task.issue.lat, task.issue.lng, input.lat, input.lng);
  let verdict = 'failed';
  if (gpsDistance > 50 || !ai.samePlace || ai.confidence < 0.7) verdict = 'suspicious';
  else if (ai.issueResolved) verdict = 'verified';
  const status = verdict === 'verified' ? 'closed' : 'reopened';
  const extension = req.file.mimetype.split('/')[1].replace('jpeg', 'jpg');
  const afterPath = `after/${task.id}/${randomUUID()}.${extension}`;
  unwrap(await supabase.storage.from(config.SUPABASE_STORAGE_BUCKET).upload(afterPath, req.file.buffer, { contentType: req.file.mimetype }), 'Could not upload after photo');
  const verification = unwrap(await supabase.from('verifications').insert({ task_id: task.id, issue_id: task.issue_id, after_photo_path: afterPath, after_lat: input.lat, after_lng: input.lng, gps_distance_m: gpsDistance, same_place: ai.samePlace, issue_resolved: ai.issueResolved, confidence: ai.confidence, verdict, reason: ai.reason }).select().single(), 'Could not save verification');
  unwrap(await supabase.from('issues').update({ status, updated_at: new Date().toISOString() }).eq('id', task.issue_id), 'Could not update issue status');
  unwrap(await supabase.from('tasks').update({ status: verdict === 'verified' ? 'completed' : 'rejected', completed_at: new Date().toISOString() }).eq('id', task.id), 'Could not finish task');
  await supabase.from('status_history').insert({ issue_id: task.issue_id, changed_by: worker.id, from_status: 'pending_verify', to_status: status, note: `${verdict}: ${ai.reason}` });
  res.status(201).json({ ...verification, status, afterPhotoUrl: await signedPhotoUrl(afterPath) });
}));

export default router;

