import { config } from '../config.js';
import { AppError } from './errors.js';

const categories = ['garbage_overflow', 'illegal_dumping', 'pothole', 'waterlogging', 'streetlight', 'road_damage', 'sewage', 'other'];
const models = [...new Set([config.GEMINI_MODEL, 'gemini-3.5-flash-lite'])];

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

export function classifyImage(file, description = '') {
  return generate([
    { text: `Classify this Indian civic issue photo. Description: ${description || 'none'}. Set isCivicIssue to true ONLY if the photo clearly shows a real public civic or municipal infrastructure problem (pothole, road damage, garbage overflow, illegal dumping, waterlogging, broken streetlight, or sewage issue). Set isCivicIssue to false for indoor rooms, people, selfies, meetings, or anything that is not a civic infrastructure issue. Return a concise factual reason. If uncertain use other and low confidence.` },
    imagePart(file)
  ], {
    type: 'OBJECT',
    required: ['isCivicIssue', 'category', 'severity', 'confidence', 'reason'],
    properties: {
      isCivicIssue: { type: 'BOOLEAN' },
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

