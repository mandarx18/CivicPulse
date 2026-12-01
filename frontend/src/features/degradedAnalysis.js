export function buildDegradedAnalysis({ apiFailure, candidates = [], draftId = `local_draft_${Date.now()}` }) {
  return {
    source: 'local-degraded',
    draft_id: draftId,
    category: null,
    severity_suggestion: 3,
    reason: `${apiFailure || 'AI analysis request failed'}. Manual category selection is active (no fabricated AI scores).`,
    candidates,
    ai_available: false,
  }
}
