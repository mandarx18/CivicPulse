import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const DRAFT_TTL_MS = 10 * 60 * 1000;
const MAX_DRAFTS = 500;
const drafts = new Map();
const consumedIds = new Map();

function photoHash(file) {
  return createHash('sha256').update(file.buffer).digest('hex');
}

function removeExpired(now = Date.now()) {
  for (const [id, draft] of drafts) {
    if (draft.expiresAt <= now) drafts.delete(id);
  }
  for (const [id, expiresAt] of consumedIds) {
    if (expiresAt <= now) consumedIds.delete(id);
  }
}

function signingSecret(secret) {
  return secret || process.env.ANALYSIS_DRAFT_SECRET || process.env.CLERK_SECRET_KEY || 'civicpulse-dev-draft-secret';
}

function signPayload(encodedPayload, secret) {
  return createHmac('sha256', signingSecret(secret)).update(encodedPayload).digest('base64url');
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
  consumedIds.set(id, draft.expiresAt);
  return structuredClone(draft.classification);
}

/**
 * Creates a compact HMAC-signed draft token so two-step Analyze -> Submit
 * works even if Vercel routes the second request to a different container.
 */
export function createSignedAnalysisDraft(file, classification, id = createAnalysisDraft(file, classification), now = Date.now(), secret) {
  const payload = {
    id,
    photoHash: photoHash(file),
    classification,
    expiresAt: now + DRAFT_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encoded, secret);
  return `${encoded}.${signature}`;
}

export function verifySignedAnalysisDraft(token, id, file, now = Date.now(), secret) {
  if (!token || typeof token !== 'string' || !id || !file?.buffer) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded, secret);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || parsed.id !== id) return null;
    if (!Number.isFinite(parsed.expiresAt) || parsed.expiresAt <= now) return null;
    if (parsed.photoHash !== photoHash(file)) return null;
    return structuredClone(parsed.classification);
  } catch {
    return null;
  }
}

export function consumeOrVerifyAnalysisDraft(id, token, file, now = Date.now(), secret) {
  removeExpired(now);
  if (!id || consumedIds.has(id)) return null;

  const hadLocalDraft = drafts.has(id);
  const local = consumeAnalysisDraft(id, file, now);
  if (local) return local;
  if (hadLocalDraft) return null;

  const verified = verifySignedAnalysisDraft(token, id, file, now, secret);
  if (!verified) return null;
  consumedIds.set(id, now + DRAFT_TTL_MS);
  return verified;
}

export function clearAnalysisDrafts() {
  drafts.clear();
  consumedIds.clear();
}
