import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { ZodError } from 'zod';
import { WARD_INFO_MAX_LENGTH, wardInfoSchema } from '../src/lib/wardInfo.js';
import {
  hasWardInfo,
  validateWardInfo,
} from '../frontend/src/features/wardInfo.js';

test('backend wardInfoSchema trims whitespace and validates required/max length', () => {
  const valid = wardInfoSchema.parse({
    ward_name_or_number: '  Ward 14 — Central Market  ',
    ward_incharge: '  Meera Nair  ',
  });
  assert.deepEqual(valid, {
    ward_name_or_number: 'Ward 14 — Central Market',
    ward_incharge: 'Meera Nair',
  });

  assert.throws(() =>
    wardInfoSchema.parse({ ward_name_or_number: '   ', ward_incharge: 'Meera' })
  );
  assert.throws(() =>
    wardInfoSchema.parse({ ward_name_or_number: 'Ward 14', ward_incharge: '' })
  );
  assert.throws(() =>
    wardInfoSchema.parse({
      ward_name_or_number: 'W'.repeat(WARD_INFO_MAX_LENGTH + 1),
      ward_incharge: 'Meera',
    })
  );
});

test('frontend validateWardInfo returns clear inline errors and trims values', () => {
  const invalid = validateWardInfo({ wardNameOrNumber: '   ', wardIncharge: '' });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.ward_name_or_number, 'Ward Name / Number is required.');
  assert.equal(invalid.errors.ward_incharge, 'Ward In-charge is required.');

  const tooLong = validateWardInfo({
    wardNameOrNumber: 'A'.repeat(101),
    wardIncharge: 'B'.repeat(101),
  });
  assert.equal(tooLong.valid, false);
  assert.match(tooLong.errors.ward_name_or_number, /100 characters/);
  assert.match(tooLong.errors.ward_incharge, /100 characters/);

  const valid = validateWardInfo({
    wardNameOrNumber: '  Ward 9  ',
    wardIncharge: '  Rohan Deshmukh  ',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.values, {
    ward_name_or_number: 'Ward 9',
    ward_incharge: 'Rohan Deshmukh',
  });
  assert.equal(hasWardInfo(valid.values), true);
  assert.equal(hasWardInfo({ ward_name_or_number: null, ward_incharge: null }), false);
});

test('ward-info CRUD HTTP flow validates, creates, reads, updates, and deletes', async () => {
  const issues = new Map([
    ['issue-1', { id: 'issue-1', ward_name_or_number: null, ward_incharge: null, updated_at: null }],
  ]);

  const app = express();
  app.use(express.json());

  app.get('/issues/:id/ward-info', (req, res) => {
    const issue = issues.get(req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });
    return res.json(issue);
  });

  const handleSave = (statusCode) => (req, res) => {
    const issue = issues.get(req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });
    const parsed = wardInfoSchema.parse(req.body);
    const updated = { ...issue, ...parsed, updated_at: new Date().toISOString() };
    issues.set(req.params.id, updated);
    return res.status(statusCode).json(updated);
  };

  app.post('/issues/:id/ward-info', handleSave(201));
  app.put('/issues/:id/ward-info', handleSave(200));

  app.delete('/issues/:id/ward-info', (req, res) => {
    const issue = issues.get(req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });
    const cleared = { ...issue, ward_name_or_number: null, ward_incharge: null, updated_at: new Date().toISOString() };
    issues.set(req.params.id, cleared);
    return res.json(cleared);
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof ZodError) return res.status(400).json({ error: 'Invalid request data' });
    return res.status(500).json({ error: err.message });
  });

  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Validation failure
    const invalidRes = await fetch(`${base}/issues/issue-1/ward-info`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ward_name_or_number: '  ', ward_incharge: '' }),
    });
    assert.equal(invalidRes.status, 400);

    // Create
    const createRes = await fetch(`${base}/issues/issue-1/ward-info`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ward_name_or_number: '  Ward 14  ', ward_incharge: '  Meera Nair  ' }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.ward_name_or_number, 'Ward 14');
    assert.equal(created.ward_incharge, 'Meera Nair');

    // Read
    const readRes = await fetch(`${base}/issues/issue-1/ward-info`);
    assert.equal(readRes.status, 200);
    const readBody = await readRes.json();
    assert.equal(readBody.ward_name_or_number, 'Ward 14');

    // Update
    const updateRes = await fetch(`${base}/issues/issue-1/ward-info`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ward_name_or_number: 'Ward 15', ward_incharge: 'Vikram Patel' }),
    });
    assert.equal(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.equal(updated.ward_name_or_number, 'Ward 15');
    assert.equal(updated.ward_incharge, 'Vikram Patel');

    // Delete
    const deleteRes = await fetch(`${base}/issues/issue-1/ward-info`, { method: 'DELETE' });
    assert.equal(deleteRes.status, 200);
    const deleted = await deleteRes.json();
    assert.equal(deleted.ward_name_or_number, null);
    assert.equal(deleted.ward_incharge, null);
  } finally {
    server.close();
  }
});
