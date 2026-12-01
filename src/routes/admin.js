import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, AppError } from '../lib/errors.js';
import { priorityScore } from '../lib/geo.js';
import { signedPhotoUrl, supabase, unwrap } from '../lib/supabase.js';
import { wardInfoSchema } from '../lib/wardInfo.js';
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

router.get('/issues', asyncRoute(async (req, res) => {
  let query = supabase.from('issues').select('*, reports(id, ticket_token, description, photo_path, created_at), tasks(id, status, assigned_at, worker_id, worker:users!tasks_worker_id_fkey(id, name, ward, phone))');
  if (req.query.status) query = query.eq('status', req.query.status);
  if (req.query.category) query = query.eq('category', req.query.category);
  const issues = unwrap(await query.order('priority_score', { ascending: false }), 'Could not load issues');
  const hydrated = await hydrateIssuesAccountability(issues);
  const result = await Promise.all(hydrated.map(async (issue) => ({
    ...issue,
    priority_score: priorityScore(issue.severity, issue.report_count, issue.created_at),
    beforePhotoUrl: await signedPhotoUrl(issue.reports?.[0]?.photo_path)
  })));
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
  const issue = unwrap(
    await supabase
      .from('issues')
      .update({ ...input, updated_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .select('id, ward_name_or_number, ward_incharge, updated_at')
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
      .update({ ward_name_or_number: null, ward_incharge: null, updated_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .select('id, ward_name_or_number, ward_incharge, updated_at')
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

router.get('/audit', asyncRoute(async (_req, res) => {
  res.json(unwrap(await supabase.from('status_history').select('*, issue:issues(category), user:users(name, role)').order('created_at', { ascending: false }).limit(250), 'Could not load audit log'));
}));

export default router;

