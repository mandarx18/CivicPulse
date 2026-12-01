import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAnalysisDrafts,
  consumeAnalysisDraft,
  consumeOrVerifyAnalysisDraft,
  createAnalysisDraft,
  createSignedAnalysisDraft,
} from '../src/lib/analysisDrafts.js';

const file = (value) => ({ buffer: Buffer.from(value) });

test('analysis drafts reuse a classification once for the identical photo', () => {
  clearAnalysisDrafts();
  const classification = { category: 'pothole', severity: 4, confidence: 0.9 };
  const id = createAnalysisDraft(file('same-photo'), classification, 1_000);

  assert.deepEqual(consumeAnalysisDraft(id, file('same-photo'), 2_000), classification);
  assert.equal(consumeAnalysisDraft(id, file('same-photo'), 2_001), null);
});

test('analysis drafts reject changed photos and expired results', () => {
  clearAnalysisDrafts();
  const changedId = createAnalysisDraft(file('original'), { category: 'sewage' }, 1_000);
  assert.equal(consumeAnalysisDraft(changedId, file('different'), 2_000), null);

  const expiredId = createAnalysisDraft(file('photo'), { category: 'pothole' }, 1_000);
  assert.equal(consumeAnalysisDraft(expiredId, file('photo'), 700_001), null);
});

test('signed analysis draft tokens work across cold serverless containers and reject tampering or wrong photo', () => {
  clearAnalysisDrafts();
  const classification = { category: 'garbage_overflow', severity: 3, confidence: 0.92 };
  const id = createAnalysisDraft(file('live-photo'), classification, 1_000);
  const token = createSignedAnalysisDraft(file('live-photo'), classification, id, 1_000, 'unit-test-secret');

  // Simulate routing to a second serverless container with empty in-memory Map
  clearAnalysisDrafts();

  assert.equal(consumeOrVerifyAnalysisDraft(id, `${token}tampered`, file('live-photo'), 2_000, 'unit-test-secret'), null);
  assert.equal(consumeOrVerifyAnalysisDraft(id, token, file('other-photo'), 2_000, 'unit-test-secret'), null);
  assert.equal(consumeOrVerifyAnalysisDraft(id, token, file('live-photo'), 700_001, 'unit-test-secret'), null);

  assert.deepEqual(
    consumeOrVerifyAnalysisDraft(id, token, file('live-photo'), 2_000, 'unit-test-secret'),
    classification
  );
  // Same container cannot replay the same draft twice
  assert.equal(consumeOrVerifyAnalysisDraft(id, token, file('live-photo'), 2_001, 'unit-test-secret'), null);
});
