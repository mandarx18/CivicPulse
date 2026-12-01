/**
 * Deterministic verification outcome evaluator combining Gemini Before/After visual comparison
 * with on-site GPS distance tolerance.
 */

export const MAX_PROOF_GPS_DISTANCE_METERS = 50;
export const MIN_PROOF_AI_CONFIDENCE = 0.7;

export function evaluateResolutionProof({
  ai,
  gpsDistanceMeters,
  motionChallenge = null,
  maxGpsMeters = MAX_PROOF_GPS_DISTANCE_METERS,
  minConfidence = MIN_PROOF_AI_CONFIDENCE,
}) {
  const photoMatched = Boolean(ai?.samePlace);
  const issueResolved = Boolean(ai?.issueResolved);
  const confidence = Number(ai?.confidence ?? 0);
  const confident = Number.isFinite(confidence) && confidence >= minConfidence;
  const locationMatched = Number.isFinite(gpsDistanceMeters) && gpsDistanceMeters <= maxGpsMeters;
  const roundedMeters = Number.isFinite(gpsDistanceMeters) ? Math.round(gpsDistanceMeters) : null;
  const aiReason = String(ai?.reason || '').trim();
  const detectedScene = String(ai?.detectedScene || '').trim() || null;
  const motionValid =
    motionChallenge?.passed !== false &&
    ai?.movementDetected !== false &&
    ai?.matchesInstruction !== false &&
    ai?.depthConsistencyValid !== false &&
    ai?.sceneGeometryValid !== false;

  if (motionValid && photoMatched && locationMatched && issueResolved && confident) {
    return {
      verdict: 'verified',
      issueStatus: 'closed',
      uiStatus: 'Resolved',
      taskStatus: 'completed',
      mismatchType: 'none',
      detectedScene,
      reason: aiReason || 'AI confirmed same location, 3D scene liveness, and resolved issue within GPS tolerance.',
    };
  }

  let verdict = 'suspicious';
  let mismatchType = 'low_confidence';
  let prefix = '';

  if (!motionValid) {
    mismatchType = 'scene_liveness';
    prefix = `3D Scene & Movement Verification Failed: ${
      ai?.motionGeometryReason ||
      motionChallenge?.summary ||
      'Live camera movement, depth consistency, or 3D scene geometry check failed.'
    }`;
  } else if (!photoMatched && !locationMatched) {
    mismatchType = 'photo_and_location';
    prefix = `Photo & GPS Location Mismatch: Before and after images do not match the same place and worker GPS is ${roundedMeters ?? 'unknown'}m away (> ${maxGpsMeters}m).`;
  } else if (!photoMatched) {
    mismatchType = 'photo';
    prefix = 'Photo Mismatch: After-resolution photo does not match the original incident scene.';
  } else if (!locationMatched) {
    mismatchType = 'location';
    prefix = `Location Mismatch: Worker GPS is ${roundedMeters ?? 'unknown'}m from the incident pin (> ${maxGpsMeters}m allowed).`;
  } else if (!issueResolved) {
    verdict = 'failed';
    mismatchType = 'not_resolved';
    prefix = 'Issue Not Resolved: Before and after photo comparison indicates the issue persists.';
  } else {
    mismatchType = 'low_confidence';
    prefix = `Low AI Confidence (${Math.round(confidence * 100)}%): Officer review required.`;
  }

  return {
    verdict,
    issueStatus: 'reopened',
    uiStatus: 'Reopened',
    taskStatus: 'rejected',
    mismatchType,
    detectedScene,
    reason: aiReason ? `${prefix} ${aiReason}` : prefix,
  };
}
