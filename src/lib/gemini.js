import { config } from '../config.js';
import { AppError } from './errors.js';

const categories = ['garbage_overflow', 'illegal_dumping', 'pothole', 'waterlogging', 'streetlight', 'road_damage', 'sewage', 'other'];
const models = [...new Set([config.GEMINI_MODEL, 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite'])];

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
        if (response.status < 500 && ![404, 429].includes(response.status)) {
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

export function classifyImage(file, description = '') {
  return generate([
    { text: `Classify this Indian civic issue photo using exactly one supported category.
Category guidance:
- pothole: a localized cavity, hole, or depression in a road surface, even when cracks surround it
- road_damage: broad cracking, erosion, collapse, or damaged roadway without one dominant pothole
- streetlight: damaged or nonfunctional street-lighting equipment; traffic signals are not streetlights
- garbage_overflow: waste overflowing a bin or collection point
- illegal_dumping: waste discarded in an unauthorized open location
- waterlogging: accumulated rain or surface water obstructing a public area
- sewage: wastewater, drain overflow, or sanitation leakage
- other: no supported civic issue is clearly visible, including unrelated indoor scenes, traffic signals, and unusably blurred images
Description: ${description || 'none'}.
Return a concise factual reason. Do not infer that equipment is nonfunctional from an intact daytime photo. If evidence is unclear, use other and low confidence.` },
    imagePart(file)
  ], {
    type: 'OBJECT',
    required: ['category', 'severity', 'confidence', 'reason'],
    properties: {
      category: { type: 'STRING', enum: categories },
      severity: { type: 'INTEGER', minimum: 1, maximum: 5 },
      confidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
      reason: { type: 'STRING' }
    }
  });
}

export function verifyResolution(beforeFile, afterFile) {
  return generate([
    { text: 'Compare BEFORE then AFTER photos of a civic issue. Decide if they show the same place and whether the issue is resolved. Be conservative. Return a concise reason.' },
    { text: 'BEFORE:' }, imagePart(beforeFile), { text: 'AFTER:' }, imagePart(afterFile)
  ], {
    type: 'OBJECT',
    required: ['samePlace', 'issueResolved', 'confidence', 'reason'],
    properties: {
      samePlace: { type: 'BOOLEAN' },
      issueResolved: { type: 'BOOLEAN' },
      confidence: { type: 'NUMBER', minimum: 0, maximum: 1 },
      reason: { type: 'STRING' }
    }
  });
}

