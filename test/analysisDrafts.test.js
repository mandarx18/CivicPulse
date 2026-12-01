import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAnalysisDrafts,
  consumeAnalysisDraft,
  createAnalysisDraft,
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
