import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isFlatDepthDetected,
  isFlatDepthSuspect,
  isMotionGeometryRejected,
  isScreenReplayDetected,
  isScreenReplaySuspect,
  isValidCivicClassification,
} from '../src/lib/gemini.js';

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

test('isScreenReplayDetected and isScreenReplaySuspect enforce tiered AI replay thresholds', () => {
  assert.equal(
    isScreenReplayDetected({
      isScreenCapture: true,
      screenReplayConfidence: 0.88,
      replayReason: 'Smartphone bezel and LCD pixel moire lines visible.',
    }),
    true
  );

  assert.equal(
    isScreenReplayDetected({ isScreenCapture: true, screenReplayConfidence: 0.45 }),
    false
  );
  assert.equal(
    isScreenReplaySuspect({ isScreenCapture: true, screenReplayConfidence: 0.45 }),
    true
  );

  assert.equal(
    isScreenReplayDetected({ isScreenCapture: false, screenReplayConfidence: 0.1 }),
    false
  );
  assert.equal(
    isScreenReplaySuspect({ isScreenCapture: false, screenReplayConfidence: 0.1 }),
    false
  );
});

test('isFlatDepthDetected and isFlatDepthSuspect validate AI 3D scene depth flags', () => {
  assert.equal(
    isFlatDepthDetected({
      isFlatReplay: true,
      depthConfidence: 0.85,
      depthAnalysis: 'Uniform focal plane with tilted monitor skew.',
    }),
    true
  );

  assert.equal(isFlatDepthDetected({ isFlatReplay: true, depthConfidence: 0.48 }), false);
  assert.equal(isFlatDepthSuspect({ isFlatReplay: true, depthConfidence: 0.48 }), true);
  assert.equal(isFlatDepthDetected({ isFlatReplay: false, depthConfidence: 0.92 }), false);
  assert.equal(isFlatDepthDetected({ depthScore: 18, depthConfidence: 0.55 }), true);
  assert.equal(isFlatDepthDetected({ isFlatReplay: false, depthScore: 84, depthConfidence: 0.9 }), false);
});

test('isMotionGeometryRejected enforces 3s movement, depth consistency, and scene geometry checks', () => {
  assert.equal(isMotionGeometryRejected({ movementDetected: false }), true);
  assert.equal(isMotionGeometryRejected({ matchesInstruction: false }), true);
  assert.equal(isMotionGeometryRejected({ depthConsistencyValid: false }), true);
  assert.equal(isMotionGeometryRejected({ sceneGeometryValid: false }), true);
  assert.equal(isMotionGeometryRejected({}, { passed: false }), true);
  assert.equal(
    isMotionGeometryRejected(
      {
        movementDetected: true,
        matchesInstruction: true,
        depthConsistencyValid: true,
        sceneGeometryValid: true,
      },
      { passed: true }
    ),
    false
  );
  assert.equal(isMotionGeometryRejected({}, null), false);
});
