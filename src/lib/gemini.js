import { config } from '../config.js';
import { AppError } from './errors.js';

const categories = ['garbage_overflow', 'illegal_dumping', 'pothole', 'waterlogging', 'streetlight', 'road_damage', 'sewage', 'other'];
const models = [...new Set([config.GEMINI_MODEL, 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite'])];

async function generate(parts, responseSchema) {
  let lastFailure = '';
  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.GEMINI_API_KEY },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0.1 }
          }),
          signal: AbortSignal.timeout(20_000)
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

export function classifyImage(file, description = '') {
  return generate([
    { text: `Classify this Indian civic issue photo AND perform screen-replay + 3D depth anti-spoof inspection.
Description: ${description || 'none'}.
1) Civic issue check: Set isCivicIssue to true ONLY if the photo depicts a real public civic or municipal infrastructure problem (pothole, road damage, garbage overflow, illegal dumping, waterlogging, broken streetlight, or sewage issue). Set isCivicIssue to false for indoor rooms, people, selfies, meetings, or non-civic scenes.
2) Screen-replay anti-spoof check: Set isScreenCapture to true ONLY if visual evidence indicates the camera photographed another digital screen or monitor (visible smartphone/tablet/monitor bezels or frames, hands holding a phone, gallery/browser/camera UI overlays, notification bars, pixelated RGB/LCD grid or wavy moire interference patterns, or backlit flat display glare against an indoor desk/room).
3) 3D depth & physical geometry check: Evaluate perspective recession, cast shadows, optical depth-of-field, and physical occlusion. Set isFlatReplay to true ONLY if the image clearly represents a flat 2D surface/display/poster reproduction lacking physical 3D scene depth (e.g. uniform focal plane across a tilted screen or printed picture), otherwise false. Set depthConfidence between 0 and 1 and write a concise factual depthAnalysis.
Do NOT flag genuine direct outdoor captures (natural wet pavement reflections, rain puddles, sunlight glare, dusk grain, or blurred motion alone are NOT screen captures or flat replays).
Set screenReplayConfidence between 0 and 1, and provide a concise factual replayReason.` },
    imagePart(file)
  ], {
    type: 'OBJECT',
    required: [
      'isCivicIssue',
      'isScreenCapture',
      'screenReplayConfidence',
      'replayReason',
      'isFlatReplay',
      'depthConfidence',
      'depthAnalysis',
      'category',
      'severity',
      'confidence',
      'reason',
    ],
    properties: {
      isCivicIssue: { type: 'BOOLEAN' },
      isScreenCapture: { type: 'BOOLEAN' },
      screenReplayConfidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
      replayReason: { type: 'STRING' },
      isFlatReplay: { type: 'BOOLEAN' },
      depthConfidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
      depthAnalysis: { type: 'STRING' },
      category: { type: 'STRING', enum: categories },
      severity: { type: 'INTEGER', minimum: 1, maximum: 5 },
      confidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
      reason: { type: 'STRING' }
    }
  });
}

export function verifyResolution(beforeFile, afterFile) {
  return generate([
    {
      text: `Recognize what is visible in the AFTER photo, compare BEFORE vs AFTER photos for a civic infrastructure repair, and verify whether the work is genuinely completed.
Decide strictly:
1) detectedScene: concise factual description of what the AI recognizes in the AFTER photo (e.g., "Repaired asphalt road surface near curb wall", "Waste bin still overflowing", or "Indoor table/person unrelated to street").
2) samePlace: true ONLY if landmarks, road surface, walls, curbs, poles, or surrounding buildings clearly match the same physical site (false if photo appears from a different street/location, screen replay, or unrelated scene).
3) issueResolved: true ONLY if samePlace is true AND the civic defect visible in BEFORE (pothole, garbage, waterlogging, damage, streetlight, sewage) is visibly repaired or cleared in AFTER.
4) confidence: number between 0 and 1.
5) reason: concise factual explanation noting whether location/landmarks match and what repair state changed between BEFORE and AFTER.`,
    },
    { text: 'BEFORE:' }, imagePart(beforeFile), { text: 'AFTER:' }, imagePart(afterFile)
  ], {
    type: 'OBJECT',
    required: ['detectedScene', 'samePlace', 'issueResolved', 'confidence', 'reason'],
    properties: {
      detectedScene: { type: 'STRING' },
      samePlace: { type: 'BOOLEAN' },
      issueResolved: { type: 'BOOLEAN' },
      confidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
      reason: { type: 'STRING' }
    }
  });
}

