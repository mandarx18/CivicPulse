import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDegradedAnalysis } from '../frontend/src/features/degradedAnalysis.js'

test('AI failure activates honest manual mode without fabricated prediction', () => {
  const result = buildDegradedAnalysis({
    apiFailure: 'AI service unavailable',
    candidates: [],
    draftId: 'test-draft',
  })

  assert.equal(result.source, 'local-degraded')
  assert.equal(result.ai_available, false)
  assert.equal(result.category, null)
  assert.equal('confidence' in result, false)
  assert.match(result.reason, /Manual category selection is active/)
})
