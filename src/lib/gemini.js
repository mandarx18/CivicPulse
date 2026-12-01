import { config } from '../config.js';
import { AppError } from './errors.js';

const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${config.GEMINI_MODEL}:generateContent`;
const categories = ['garbage_overflow', 'illegal_dumping', 'pothole', 'waterlogging', 'streetlight', 'road_damage', 'sewage', 'other'];

async function generate(parts, responseSchema) {
  let lastFailure = '';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0.1 }
      }),
      signal: AbortSignal.timeout(30_000)
    });
    if (response.ok) {
      const body = await response.json();
      const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new AppError(502, 'AI service returned no result');
      return JSON.parse(text);
    }

    lastFailure = await response.text();
    if (![429, 503].includes(response.status) || attempt === 2) break;
    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
  throw new AppError(502, 'AI service failed', lastFailure);
}

const imagePart = (file) => ({ inlineData: { mimeType: file.mimetype, data: file.buffer.toString('base64') } });

export function classifyImage(file, description = '') {
  return generate([
    { text: `Classify this Indian civic issue photo. Description: ${description || 'none'}. Return a concise factual reason. If uncertain use other and low confidence.` },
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

