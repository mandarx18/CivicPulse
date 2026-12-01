import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidCivicClassification } from '../src/lib/gemini.js';

test('isValidCivicClassification blocks non-civic images and allows valid civic issues', () => {
  assert.equal(
    isValidCivicClassification({
      isCivicIssue: false,
      category: 'other',
      severity: 1,
      confidence: 0.9,
      reason: 'The image shows individuals indoors, likely at an event or meeting, and does not depict any civic infrastructure issue.',
    }),
    false
  );

  assert.equal(
    isValidCivicClassification({
      category: 'other',
      severity: 1,
      confidence: 0.2,
      reason: 'The photo does not depict any civic infrastructure issue.',
    }),
    false
  );

  assert.equal(
    isValidCivicClassification({
      isCivicIssue: true,
      category: 'pothole',
      severity: 4,
      confidence: 0.92,
      reason: 'Deep asphalt pothole on a busy road lane.',
    }),
    true
  );

  assert.equal(
    isValidCivicClassification({
      isCivicIssue: true,
      category: 'other',
      severity: 3,
      confidence: 0.78,
      reason: 'Damaged roadside guardrail near pedestrian crossing.',
    }),
    true
  );
});
