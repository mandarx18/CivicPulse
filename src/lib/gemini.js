import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { AppError } from './errors.js';

const categories = ['garbage_overflow', 'illegal_dumping', 'pothole', 'waterlogging', 'streetlight', 'road_damage', 'sewage', 'other'];
const models = [...new Set([config.GEMINI_MODEL, 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite'])];

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadReferencePart(filename) {
  try {
    const buffer = readFileSync(join(__dirname, '..', 'assets', 'refs', filename));
    return { inlineData: { mimeType: 'image/jpeg', data: buffer.toString('base64') } };
  } catch {
    return null;
  }
}

const REFERENCE_EXAMPLES = [
  {
    label: 'REFERENCE EXAMPLE 1 — GENUINE REAL OUTDOOR PHOTO (isScreenCapture=false, isFlatReplay=false, depthScore=88): Sharp asphalt grain, crisp shadows, natural sunlight, real 3D near/mid/far depth.',
    part: loadReferencePart('real-civic.jpg'),
  },
  {
    label: 'REFERENCE EXAMPLE 2 — FAKE SCREEN RE-CAPTURE (isScreenCapture=true, isFlatReplay=true, depthScore=15): Re-photographed off a display showing top ceiling light reflection dashes, soft washed textures, lifted dark shadows, and cropped monitor bezel.',
    part: loadReferencePart('fake-screen.jpg'),
  },
  {
    label: 'REFERENCE EXAMPLE 3 — FAKE GLARE SCREEN RE-CAPTURE (isScreenCapture=true, isFlatReplay=true, depthScore=12): Backlit display glare wash + optical softness + flat screen surface.',
    part: loadReferencePart('fake-screen-glare.jpg'),
  },
].filter((ref) => Boolean(ref.part));

async function generate(parts, responseSchema) {
  let lastFailure = '';
  const deadlineMs = Date.now() + 45_000;
  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs < 3_000) break;
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.GEMINI_API_KEY },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0.1 }
          }),
          signal: AbortSignal.timeout(Math.min(15_000, remainingMs))
        });
        if (response.ok) {
          const body = await response.json();
          const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!text) throw new Error('AI service returned no result');
          return JSON.parse(text);
        }

        lastFailure = await response.text();
        if (response.status === 429) {
          throw new AppError(429, 'Gemini API quota reached', lastFailure);
        }
        if (response.status < 500 && response.status !== 404) {
          throw new AppError(502, 'AI service rejected the request', lastFailure);
        }
      } catch (error) {
        if (error instanceof AppError) throw error;
        lastFailure = error.message;
      }
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new AppError(502, 'AI service failed', lastFailure);
}

const imagePart = (file) => ({ inlineData: { mimeType: file.mimetype, data: file.buffer.toString('base64') } });

const NON_CIVIC_REASON_PATTERN =
  /\b(does not depict|do not depict|not depict any civic|no identifiable civic|does not show any civic|not a civic|no civic (infrastructure )?issue|unrelated to (public )?civic)\b/i;

export function isValidCivicClassification(ai) {
  if (!ai || typeof ai !== 'object') return false;
  if (ai.isCivicIssue === false) return false;
  if (NON_CIVIC_REASON_PATTERN.test(String(ai.reason || ''))) return false;
  return true;
}

export function isScreenReplayDetected(ai) {
  if (!ai || typeof ai !== 'object') return false;
  if (ai.isScreenCapture !== true) return false;
  if (ai.screenReplayConfidence !== undefined && Number(ai.screenReplayConfidence) < 0.55) {
    return false;
  }
  return true;
}

export function isScreenReplaySuspect(ai) {
  if (!ai || typeof ai !== 'object') return false;
  if (isScreenReplayDetected(ai)) return false;
  const conf = Number(ai.screenReplayConfidence);
  if (ai.isScreenCapture === true && Number.isFinite(conf) && conf >= 0.35) return true;
  if (Number.isFinite(conf) && conf >= 0.5) return true;
  return false;
}

export function isFlatDepthDetected(ai) {
  if (!ai || typeof ai !== 'object') return false;
  if (ai.depthScore !== undefined && Number.isFinite(Number(ai.depthScore))) {
    if (Number(ai.depthScore) <= 30 && ai.isFlatReplay !== false) return true;
  }
  if (ai.isFlatReplay !== true) return false;
  if (ai.depthConfidence !== undefined && Number(ai.depthConfidence) < 0.6) {
    return false;
  }
  return true;
}

export function isFlatDepthSuspect(ai) {
  if (!ai || typeof ai !== 'object') return false;
  if (isFlatDepthDetected(ai)) return false;
  const conf = Number(ai.depthConfidence);
  return ai.isFlatReplay === true && Number.isFinite(conf) && conf >= 0.4;
}

export function isMotionGeometryRejected(ai, clientMotion = null) {
  if (clientMotion && clientMotion.passed === false) return true;
  if (!ai || typeof ai !== 'object') return false;
  if (ai.sceneGeometryValid === false) return true;
  if (ai.depthConsistencyValid === false) return true;
  if (ai.movementDetected === false) return true;
  if (ai.matchesInstruction === false) return true;
  return false;
}

function buildMotionSequenceParts(motionContext) {
  const sequenceFiles = Array.isArray(motionContext?.sequenceFiles)
    ? motionContext.sequenceFiles.filter((f) => f?.buffer)
    : [];
  if (sequenceFiles.length < 2) {
    return { hasSequence: false, parts: [], instructionLabel: '' };
  }
  const instructionLabel = String(motionContext?.instruction || 'left').toUpperCase();
  const parts = [];
  sequenceFiles.forEach((frame, idx) => {
    parts.push({
      text: `3-SECOND LIVE VIDEO SEQUENCE FRAME ${idx + 1}/${sequenceFiles.length} (requested instruction: MOVE CAMERA ${instructionLabel}):`,
    });
    parts.push(imagePart(frame));
  });
  return { hasSequence: true, parts, instructionLabel };
}

export function classifyImage(file, description = '', motionContext = null) {
  const seq = buildMotionSequenceParts(motionContext);
  const motionPrompt = seq.hasSequence
    ? `\n4) 3-Second Video Movement, Depth Consistency & Scene Geometry check:
You are given ${seq.parts.length / 2} ordered frames recorded over 3 seconds followed by the final photo. Requested movement: MOVE CAMERA ${seq.instructionLabel}.
- Set movementDetected=true ONLY if continuous natural camera motion appears across the sequence frames (false if static or single-image freeze).
- Set matchesInstruction=true if frame progression aligns with MOVE CAMERA ${seq.instructionLabel} (natural hand tremor or slight diagonal drift is OK; opposite direction or unrelated jump-cut is false).
- Set observedDirection to one of: left, right, closer, farther, static, unclear.
- Set depthConsistencyValid=true ONLY if foreground and background features obey consistent 3D depth parallax/foreshortening across frames (false if rigidly shifting flat 2D display/poster).
- Set sceneGeometryValid=true ONLY if the scene has coherent physical 3D outdoor geometry across the sequence (false for screen replay, moire, bezel edges, or fake/spliced images).
- Write a concise factual motionGeometryReason.`
    : '';

  const required = [
    'isCivicIssue',
    'isScreenCapture',
    'screenReplayConfidence',
    'replayReason',
    'isFlatReplay',
    'depthScore',
    'depthLayers',
    'depthConfidence',
    'depthAnalysis',
    'category',
    'severity',
    'confidence',
    'reason',
    ...(seq.hasSequence
      ? [
          'movementDetected',
          'matchesInstruction',
          'observedDirection',
          'depthConsistencyValid',
          'sceneGeometryValid',
          'motionGeometryReason',
        ]
      : []),
  ];

  const properties = {
    isCivicIssue: { type: 'BOOLEAN' },
    isScreenCapture: { type: 'BOOLEAN' },
    screenReplayConfidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
    replayReason: { type: 'STRING' },
    isFlatReplay: { type: 'BOOLEAN' },
    depthScore: { type: 'INTEGER', minimum: 0, maximum: 100 },
    depthLayers: { type: 'STRING' },
    depthConfidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
    depthAnalysis: { type: 'STRING' },
    category: { type: 'STRING', enum: categories },
    severity: { type: 'INTEGER', minimum: 1, maximum: 5 },
    confidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
    reason: { type: 'STRING' },
    ...(seq.hasSequence
      ? {
          movementDetected: { type: 'BOOLEAN' },
          matchesInstruction: { type: 'BOOLEAN' },
          observedDirection: {
            type: 'STRING',
            enum: ['left', 'right', 'closer', 'farther', 'static', 'unclear'],
          },
          depthConsistencyValid: { type: 'BOOLEAN' },
          sceneGeometryValid: { type: 'BOOLEAN' },
          motionGeometryReason: { type: 'STRING' },
        }
      : {}),
  };

  const referenceParts = REFERENCE_EXAMPLES.flatMap((ref) => [{ text: ref.label }, ref.part]);

  return generate(
    [
      {
        text: `Classify this Indian civic issue photo AND perform trained real-vs-fake screen-replay + AI monocular 3D depth detection.
Description: ${description || 'none'}.
First inspect the attached trained visual REFERENCE EXAMPLES (genuine direct photo vs fake re-photographed screen examples) and apply those exact forensic standards to the FINAL EVIDENCE PHOTOGRAPH:
1) Civic issue check: Set isCivicIssue to true ONLY if the photo depicts a real public civic or municipal infrastructure problem (pothole, road damage, garbage overflow, illegal dumping, waterlogging, broken streetlight, or sewage issue). Set isCivicIssue to false for indoor rooms, people, selfies, meetings, or non-civic scenes.
2) Trained fake-screen & source anti-spoof check: Compare the candidate photo visually against REFERENCE EXAMPLE 1 (REAL) vs REFERENCE EXAMPLES 2 & 3 (FAKE SCREEN RE-CAPTURE). Set isScreenCapture to true (with screenReplayConfidence >= 0.78) if ANY of these fake-screen cues appear:
   - Glass surface reflections: horizontal white ceiling/tube light reflection dashes across road/sky, blown-out white display glare haze across parts of the frame, or milky room glare washes over dark areas.
   - Cropped display borders: narrow dark monitor/phone bezel edges along margins or tilted rectangular corners.
   - Backlit display optics & overlays: soft optical focus with bright-edge bloom, lifted washed shadows, subtle LCD pixel/moire stripes, UI controls, or digital stock watermarks.
3) AI Depth Detector (monocular 3D depth estimation): Analyze occlusion edges, perspective recession, shadow anchoring, and focal depth-of-field across near/mid/far scene planes.
   - Estimate depthScore (0..100): <= 30 means flat 2D screen/printed picture on a single focal plane; >= 65 means true multi-plane 3D outdoor depth.
   - Set depthLayers describing detected physical depth planes (e.g., "Foreground sidewalk 0.9m, mid-ground waste pile 2m, background road 5m+" or "Flat single backlit screen plane ~0.4m").
   - Set isFlatReplay to true ONLY if the photo lacks real 3D physical depth (flat screen, monitor, or printed replay), otherwise false. Set depthConfidence (0..1) and concise depthAnalysis.
Do NOT flag genuine crisp outdoor captures (wet puddles, sunlight, shadows, or dust alone are NOT fake screen captures).
Set screenReplayConfidence between 0 and 1, and provide a concise factual replayReason.${motionPrompt}`,
      },
      ...referenceParts,
      ...seq.parts,
      { text: 'FINAL EVIDENCE PHOTOGRAPH TO INSPECT:' },
      imagePart(file),
    ],
    { type: 'OBJECT', required, properties }
  );
}

export function verifyResolution(beforeFile, afterFile, motionContext = null) {
  const seq = buildMotionSequenceParts(motionContext);
  const motionPrompt = seq.hasSequence
    ? `\n6) 3-Second Worker Live Video Movement & Scene Geometry check:
An ordered ${seq.parts.length / 2}-frame AFTER video sequence is attached. Requested camera movement: MOVE CAMERA ${seq.instructionLabel}.
- movementDetected: true ONLY if camera visibly moves across the sequence frames (false if static photo spoof).
- matchesInstruction: true if sequence motion aligns with MOVE CAMERA ${seq.instructionLabel}.
- depthConsistencyValid: true ONLY if foreground/background objects show authentic 3D depth parallax (false if flat 2D screen/poster shift).
- sceneGeometryValid: true ONLY if physical 3D scene continuity holds with no screen bezel/moire replay cues.
- motionGeometryReason: concise factual summary of sequence motion and 3D depth verification.`
    : '';

  const required = [
    'detectedScene',
    'samePlace',
    'issueResolved',
    'confidence',
    'reason',
    ...(seq.hasSequence
      ? [
          'movementDetected',
          'matchesInstruction',
          'depthConsistencyValid',
          'sceneGeometryValid',
          'motionGeometryReason',
        ]
      : []),
  ];

  const properties = {
    detectedScene: { type: 'STRING' },
    samePlace: { type: 'BOOLEAN' },
    issueResolved: { type: 'BOOLEAN' },
    confidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
    reason: { type: 'STRING' },
    ...(seq.hasSequence
      ? {
          movementDetected: { type: 'BOOLEAN' },
          matchesInstruction: { type: 'BOOLEAN' },
          depthConsistencyValid: { type: 'BOOLEAN' },
          sceneGeometryValid: { type: 'BOOLEAN' },
          motionGeometryReason: { type: 'STRING' },
        }
      : {}),
  };

  return generate(
    [
      {
        text: `Recognize what is visible in the AFTER photo, compare BEFORE vs AFTER photos for a civic infrastructure repair, and verify whether the work is genuinely completed.
Decide strictly:
1) detectedScene: concise factual description of what the AI recognizes in the AFTER photo (e.g., "Repaired asphalt road surface near curb wall", "Waste bin still overflowing", or "Indoor table/person unrelated to street").
2) samePlace: true ONLY if landmarks, road surface, walls, curbs, poles, or surrounding buildings clearly match the same physical site (false if photo appears from a different street/location, screen replay, or unrelated scene).
3) issueResolved: true ONLY if samePlace is true AND the civic defect visible in BEFORE (pothole, garbage, waterlogging, damage, streetlight, sewage) is visibly repaired or cleared in AFTER.
4) confidence: number between 0 and 1.
5) reason: concise factual explanation noting whether location/landmarks match and what repair state changed between BEFORE and AFTER.${motionPrompt}`,
      },
      { text: 'BEFORE:' },
      imagePart(beforeFile),
      ...seq.parts,
      { text: 'AFTER:' },
      imagePart(afterFile),
    ],
    { type: 'OBJECT', required, properties }
  );
}

