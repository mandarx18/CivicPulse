import { createHash, randomUUID } from 'node:crypto';

const DRAFT_TTL_MS = 10 * 60 * 1000;
const MAX_DRAFTS = 500;
const drafts = new Map();

function photoHash(file) {
  return createHash('sha256').update(file.buffer).digest('hex');
}

function removeExpired(now = Date.now()) {
  for (const [id, draft] of drafts) {
    if (draft.expiresAt <= now) drafts.delete(id);
  }
}

export function createAnalysisDraft(file, classification, now = Date.now()) {
  removeExpired(now);
  while (drafts.size >= MAX_DRAFTS) drafts.delete(drafts.keys().next().value);

  const id = randomUUID();
  drafts.set(id, {
    photoHash: photoHash(file),
    classification: structuredClone(classification),
    expiresAt: now + DRAFT_TTL_MS,
  });
  return id;
}

export function consumeAnalysisDraft(id, file, now = Date.now()) {
  removeExpired(now);
  const draft = drafts.get(id);
  if (!draft || draft.photoHash !== photoHash(file)) return null;

  drafts.delete(id);
  return structuredClone(draft.classification);
}

export function clearAnalysisDrafts() {
  drafts.clear();
}

