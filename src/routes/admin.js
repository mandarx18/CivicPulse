import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { asyncRoute, AppError } from '../lib/errors.js';
import { priorityScore } from '../lib/geo.js';
import { resolvePhotoUrl, supabase, unwrap } from '../lib/supabase.js';
import { wardInfoSchema } from '../lib/wardInfo.js';
import { upload } from '../middleware/upload.js';
import { hydrateIssuesAccountability } from '../services/accountability.js';
import { syncClerkUser, syncUser } from '../services/users.js';
import { listClerkUsers, setClerkUserRole } from '../services/clerk.js';

const router = Router();

router.get('/users', asyncRoute(async (req, res) => {
  const input = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    query: z.string().trim().max(100).default('')
  }).parse(req.query);
  const result = await listClerkUsers(input);
  res.json({
    totalCount: result.totalCount ?? result.total_count ?? result.data.length,
    users: result.data.map((user) => ({
      clerkUserId: user.id,
      name: [user.first_name, user.last_name].filter(Boolean).join(' ') || null,
      email: user.email_addresses?.find((item) => item.id === user.primary_email_address_id)?.email_address ?? null,
      role: user.public_metadata?.role ?? null,
      ward: user.public_metadata?.ward ?? null,
      createdAt: user.created_at,
      lastSignInAt: user.last_sign_in_at
    }))
  });
}));

router.patch('/users/:clerkUserId/role', asyncRoute(async (req, res) => {
  const { role } = z.object({ role: z.enum(['admin', 'citizen', 'worker']) }).parse(req.body);
  if (req.params.clerkUserId === req.auth.userId && role !== 'admin') {
    throw new AppError(409, 'You cannot remove your own admin role');
  }
  const clerkUser = await setClerkUserRole(req.params.clerkUserId, role);
  const localUser = await syncClerkUser(clerkUser);
  res.json({
    clerkUserId: clerkUser.id,
    role: localUser.role,
    name: localUser.name,
    ward: localUser.ward
  });
}));

async function latestAdminVerification(verifications, issueId) {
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
    after_photo_path: undefined,
  }];
}

router.get('/issues', asyncRoute(async (req, res) => {
  let query = supabase.from('issues').select('*, reports(id, ticket_token, description, photo_path, created_at), tasks(id, status, assigned_at, worker_id, worker:users!tasks_worker_id_fkey(id, name, ward, phone)), verifications(id, verdict, reason, same_place, issue_resolved, confidence, gps_distance_m, after_photo_path, created_at)');
  if (req.query.status) query = query.eq('status', req.query.status);
  if (req.query.category) query = query.eq('category', req.query.category);
  const issues = unwrap(await query.order('priority_score', { ascending: false }), 'Could not load issues');
  const hydrated = await hydrateIssuesAccountability(issues);
  const result = await Promise.all(hydrated.map(async (issue) => {
    const beforePath = issue.reports?.find((report) => report?.photo_path)?.photo_path;
    const beforeFallbackUrl = beforePath ? `/api/share/issue/${issue.id}/image` : null;
    return {
      ...issue,
      priority_score: priorityScore(issue.severity, issue.report_count, issue.created_at),
      beforePhotoUrl: await resolvePhotoUrl(beforePath, beforeFallbackUrl),
      beforePhotoFallbackUrl: beforeFallbackUrl,
      verifications: await latestAdminVerification(issue.verifications, issue.id),
    };
  }));
  res.json(result);
}));

router.get('/workers', asyncRoute(async (_req, res) => {
  const clerkUsers = await listClerkUsers({ limit: 100, offset: 0, query: '' });
  const clerkWorkers = clerkUsers.data.filter((user) => user.public_metadata?.role === 'worker');
  await Promise.all(clerkWorkers.map((user) => syncClerkUser(user)));
  res.json(unwrap(await supabase.from('users').select('id, clerk_user_id, name, ward, phone').eq('role', 'worker').order('name'), 'Could not load workers'));
}));

router.patch('/issues/:id/classification', asyncRoute(async (req, res) => {
  const input = z.object({ category: z.enum(['garbage_overflow', 'illegal_dumping', 'pothole', 'waterlogging', 'streetlight', 'road_damage', 'sewage', 'other']), severity: z.number().int().min(1).max(5) }).parse(req.body);
  const issue = unwrap(await supabase.from('issues').update({ ...input, needs_review: false, updated_at: new Date().toISOString() }).eq('id', req.params.id).select().maybeSingle(), 'Could not update classification');
  if (!issue) throw new AppError(404, 'Issue not found');
  res.json(issue);
}));

async function upsertWardInfo(req, res, statusCode) {
  const input = wardInfoSchema.parse(req.body);
  const updateFields = {
    ward_name_or_number: input.ward_name_or_number,
    ward_incharge: input.ward_incharge,
    updated_at: new Date().toISOString(),
  };
  if (input.ward_id !== undefined) {
    updateFields.ward_id = input.ward_id;
  }
  const issue = unwrap(
    await supabase
      .from('issues')
      .update(updateFields)
      .eq('id', req.params.id)
      .select('id, ward_id, ward_name_or_number, ward_incharge, updated_at')
      .maybeSingle(),
    'Could not save ward info'
  );
  if (!issue) throw new AppError(404, 'Issue not found');
  res.status(statusCode).json(issue);
}

router.get('/issues/:id/ward-info', asyncRoute(async (req, res) => {
  const issue = unwrap(
    await supabase
      .from('issues')
      .select('id, ward_name_or_number, ward_incharge, updated_at')
      .eq('id', req.params.id)
      .maybeSingle(),
    'Could not load ward info'
  );
  if (!issue) throw new AppError(404, 'Issue not found');
  res.json(issue);
}));

router.post('/issues/:id/ward-info', asyncRoute((req, res) => upsertWardInfo(req, res, 201)));
router.put('/issues/:id/ward-info', asyncRoute((req, res) => upsertWardInfo(req, res, 200)));
router.patch('/issues/:id/ward-info', asyncRoute((req, res) => upsertWardInfo(req, res, 200)));

router.delete('/issues/:id/ward-info', asyncRoute(async (req, res) => {
  const issue = unwrap(
    await supabase
      .from('issues')
      .update({ ward_id: null, ward_name_or_number: null, ward_incharge: null, updated_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .select('id, ward_id, ward_name_or_number, ward_incharge, updated_at')
      .maybeSingle(),
    'Could not delete ward info'
  );
  if (!issue) throw new AppError(404, 'Issue not found');
  res.json(issue);
}));

router.post('/issues/:id/assign', asyncRoute(async (req, res) => {
  const { workerId } = z.object({ workerId: z.string().trim().min(1).max(128) }).parse(req.body);
  const admin = await syncUser(req.auth);
  const worker = unwrap(await supabase.from('users').select('id').eq('id', workerId).eq('role', 'worker').maybeSingle(), 'Could not verify worker');
  if (!worker) throw new AppError(400, 'Worker not found');
  const issue = unwrap(await supabase.from('issues').select('id, status').eq('id', req.params.id).maybeSingle(), 'Could not load issue');
  if (!issue) throw new AppError(404, 'Issue not found');
  if (['closed', 'pending_verify'].includes(issue.status)) throw new AppError(409, 'Issue cannot be assigned in its current status');
  await supabase.from('tasks').update({ status: 'cancelled' }).eq('issue_id', issue.id).in('status', ['assigned', 'in_progress']);
  const task = unwrap(await supabase.from('tasks').insert({ issue_id: issue.id, worker_id: workerId, assigned_by: admin.id }).select().single(), 'Could not assign task');
  unwrap(await supabase.from('issues').update({ status: 'assigned', updated_at: new Date().toISOString() }).eq('id', issue.id), 'Could not update issue');
  await supabase.from('status_history').insert({ issue_id: issue.id, changed_by: admin.id, from_status: issue.status, to_status: 'assigned', note: 'Worker assigned' });
  res.status(201).json(task);
}));

async function handleOfficerReview(req, res) {
  const input = z.object({
    decision: z.enum(['approve', 'reopen']),
    reason: z.string().trim().max(500).optional().default(''),
  }).parse(req.body);
  const admin = await syncUser(req.auth);
  const issue = unwrap(await supabase.from('issues').select('id, status').eq('id', req.params.id).maybeSingle(), 'Could not load issue');
  if (!issue) throw new AppError(404, 'Issue not found');
  const nextStatus = input.decision === 'approve' ? 'closed' : 'reopened';
  const updated = unwrap(
    await supabase
      .from('issues')
      .update({ status: nextStatus, needs_review: nextStatus === 'reopened', updated_at: new Date().toISOString() })
      .eq('id', issue.id)
      .select()
      .single(),
    'Could not update issue review decision'
  );
  await supabase.from('status_history').insert({
    issue_id: issue.id,
    changed_by: admin.id,
    from_status: issue.status,
    to_status: nextStatus,
    note: input.reason || (nextStatus === 'closed' ? 'Officer approved resolution.' : 'Reopened by officer for rework.'),
  });
  res.json(updated);
}

router.post('/issues/:id/review', asyncRoute(handleOfficerReview));
router.post('/incidents/:id/review', asyncRoute(handleOfficerReview));

router.get('/audit', asyncRoute(async (_req, res) => {
  res.json(unwrap(await supabase.from('status_history').select('*, issue:issues(category), user:users(name, role)').order('created_at', { ascending: false }).limit(250), 'Could not load audit log'));
}));

const wardUuidSchema = z.string().uuid('Invalid ward ID');

async function uploadInchargePhoto(file) {
  const extension = (file.mimetype.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const objectPath = `ward-incharge/${randomUUID()}.${extension}`;
  unwrap(
    await supabase.storage
      .from(config.SUPABASE_STORAGE_BUCKET)
      .upload(objectPath, file.buffer, { contentType: file.mimetype }),
    'Ward in-charge photo upload failed'
  );
  return objectPath;
}

function formatWardRow(row) {
  if (!row) return null;
  const isMeeraDemo = String(row.incharge_name || '').trim().toLowerCase() === 'meera nair';
  const hasPhoto = Boolean(row.incharge_photo_path) || isMeeraDemo;
  const version = encodeURIComponent(String(row.updated_at || '1'));
  return {
    id: row.id,
    ward_name_or_number: row.ward_name_or_number,
    ward_incharge: row.incharge_name,
    incharge_designation: row.incharge_designation || 'Ward Officer',
    ward_incharge_photo_url: hasPhoto ? `/share/ward/${row.id}/photo?v=${version}` : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

router.get('/wards', asyncRoute(async (_req, res) => {
  const { data, error } = await supabase
    .from('wards')
    .select('*')
    .order('ward_name_or_number', { ascending: true });

  if (error?.code === 'PGRST205') {
    return res.json([]);
  }
  const rows = unwrap({ data, error }, 'Could not load ward info');
  res.json(rows.map(formatWardRow));
}));

router.post('/wards', upload.single('photo'), asyncRoute(async (req, res) => {
  const input = wardInfoSchema.parse(req.body);
  const payload = {
    ward_name_or_number: input.ward_name_or_number,
    incharge_name: input.ward_incharge,
  };
  if (req.file) {
    payload.incharge_photo_path = await uploadInchargePhoto(req.file);
  }

  const { data, error } = await supabase
    .from('wards')
    .insert(payload)
    .select('*')
    .single();

  if (error?.code === 'PGRST205' || error?.code === '42703' || error?.code === 'PGRST204') {
    throw new AppError(503, 'Database migration pending: run supabase/setup.sql in Supabase SQL Editor.');
  }
  res.status(201).json(formatWardRow(unwrap({ data, error }, 'Could not create ward info')));
}));

async function updateWardRecord(req, res) {
  const idParsed = wardUuidSchema.safeParse(req.params.id);
  if (!idParsed.success) throw new AppError(400, 'Invalid ward ID');
  const input = wardInfoSchema.parse(req.body);

  const payload = {
    ward_name_or_number: input.ward_name_or_number,
    incharge_name: input.ward_incharge,
    updated_at: new Date().toISOString(),
  };

  if (req.file) {
    payload.incharge_photo_path = await uploadInchargePhoto(req.file);
  } else if (req.body?.removePhoto === 'true' || req.body?.removePhoto === true) {
    payload.incharge_photo_path = null;
  }

  const { data, error } = await supabase
    .from('wards')
    .update(payload)
    .eq('id', idParsed.data)
    .select('*')
    .maybeSingle();

  if (error?.code === 'PGRST205' || error?.code === '42703' || error?.code === 'PGRST204') {
    throw new AppError(503, 'Database migration pending: run supabase/setup.sql in Supabase SQL Editor.');
  }
  const updated = unwrap({ data, error }, 'Could not update ward info');
  if (!updated) throw new AppError(404, 'Ward info not found');
  res.json(formatWardRow(updated));
}

router.put('/wards/:id', upload.single('photo'), asyncRoute(updateWardRecord));
router.patch('/wards/:id', upload.single('photo'), asyncRoute(updateWardRecord));

router.delete('/wards/:id', asyncRoute(async (req, res) => {
  const idParsed = wardUuidSchema.safeParse(req.params.id);
  if (!idParsed.success) throw new AppError(400, 'Invalid ward ID');

  const { data, error } = await supabase
    .from('wards')
    .delete()
    .eq('id', idParsed.data)
    .select('id')
    .maybeSingle();

  if (error?.code === 'PGRST205') {
    throw new AppError(503, 'Database migration pending: run supabase/setup.sql in Supabase SQL Editor.');
  }
  const deleted = unwrap({ data, error }, 'Could not delete ward info');
  if (!deleted) throw new AppError(404, 'Ward info not found');
  res.json({ deleted: true, id: deleted.id });
}));

export default router;

