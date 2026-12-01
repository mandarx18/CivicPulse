import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateResolutionProof } from '../src/lib/verification.js';

test('evaluateResolutionProof marks issue Resolved when photo, location, and AI resolution match', () => {
  const result = evaluateResolutionProof({
    ai: {
      detectedScene: 'Clean patched asphalt road surface near school gate wall.',
      samePlace: true,
      issueResolved: true,
      confidence: 0.91,
      reason: 'Road surface restored with matching curb landmarks.',
    },
    gpsDistanceMeters: 18,
  });

  assert.equal(result.verdict, 'verified');
  assert.equal(result.issueStatus, 'closed');
  assert.equal(result.uiStatus, 'Resolved');
  assert.equal(result.taskStatus, 'completed');
  assert.equal(result.mismatchType, 'none');
  assert.equal(result.detectedScene, 'Clean patched asphalt road surface near school gate wall.');
});

test('evaluateResolutionProof reopens issue in Admin on photo mismatch', () => {
  const result = evaluateResolutionProof({
    ai: {
      samePlace: false,
      issueResolved: true,
      confidence: 0.88,
      reason: 'Surroundings show a different street corner.',
    },
    gpsDistanceMeters: 12,
  });

  assert.equal(result.verdict, 'suspicious');
  assert.equal(result.issueStatus, 'reopened');
  assert.equal(result.uiStatus, 'Reopened');
  assert.equal(result.taskStatus, 'rejected');
  assert.equal(result.mismatchType, 'photo');
  assert.match(result.reason, /Photo Mismatch/);
});

test('evaluateResolutionProof reopens issue in Admin on GPS location mismatch', () => {
  const result = evaluateResolutionProof({
    ai: {
      samePlace: true,
      issueResolved: true,
      confidence: 0.9,
      reason: 'Clean road visible.',
    },
    gpsDistanceMeters: 145,
  });

  assert.equal(result.verdict, 'suspicious');
  assert.equal(result.issueStatus, 'reopened');
  assert.equal(result.uiStatus, 'Reopened');
  assert.equal(result.mismatchType, 'location');
  assert.match(result.reason, /Location Mismatch/);
});

test('evaluateResolutionProof reopens issue in Admin when both photo and GPS location mismatch', () => {
  const result = evaluateResolutionProof({
    ai: {
      samePlace: false,
      issueResolved: false,
      confidence: 0.82,
      reason: 'Unrelated image taken away from site.',
    },
    gpsDistanceMeters: 310,
  });

  assert.equal(result.verdict, 'suspicious');
  assert.equal(result.issueStatus, 'reopened');
  assert.equal(result.uiStatus, 'Reopened');
  assert.equal(result.mismatchType, 'photo_and_location');
  assert.match(result.reason, /Photo & GPS Location Mismatch/);
});

test('evaluateResolutionProof reopens issue when same place is still unresolved', () => {
  const result = evaluateResolutionProof({
    ai: {
      samePlace: true,
      issueResolved: false,
      confidence: 0.86,
      reason: 'Garbage pile remains uncollected near the bin.',
    },
    gpsDistanceMeters: 9,
  });

  assert.equal(result.verdict, 'failed');
  assert.equal(result.issueStatus, 'reopened');
  assert.equal(result.uiStatus, 'Reopened');
  assert.equal(result.mismatchType, 'not_resolved');
});

test('evaluateResolutionProof reopens issue when 3s movement or 3D scene geometry fails', () => {
  const result = evaluateResolutionProof({
    ai: {
      samePlace: true,
      issueResolved: true,
      confidence: 0.92,
      movementDetected: true,
      matchesInstruction: false,
      depthConsistencyValid: false,
      sceneGeometryValid: false,
      motionGeometryReason: 'Sequence shifts rigidly like a tilted display replay.',
      reason: 'Fixed surface shown.',
    },
    gpsDistanceMeters: 12,
    motionChallenge: { passed: true, instruction: 'left' },
  });

  assert.equal(result.verdict, 'suspicious');
  assert.equal(result.issueStatus, 'reopened');
  assert.equal(result.uiStatus, 'Reopened');
  assert.equal(result.mismatchType, 'scene_liveness');
  assert.match(result.reason, /3D Scene & Movement Verification Failed/);
});
