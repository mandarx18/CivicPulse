import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { classifyImage } from '../src/lib/gemini.js'
import { config } from '../src/config.js'

const evaluationRoot = path.resolve('evaluation')
const manifest = JSON.parse(await readFile(path.join(evaluationRoot, 'manifest.json'), 'utf8'))
const runName = process.argv.find((argument) => argument.startsWith('--run='))?.slice(6)
const outputRoot = runName ? path.join(evaluationRoot, 'iterations', runName) : evaluationRoot
await mkdir(outputRoot, { recursive: true })
const resultsPath = path.join(outputRoot, 'results.json')
const summaryPath = path.join(outputRoot, 'summary.json')
const csvPath = path.join(outputRoot, 'results.csv')
const reportPath = path.join(outputRoot, 'report.md')

let results = []
try {
  results = JSON.parse(await readFile(resultsPath, 'utf8')).results || []
} catch {
  // A first run starts with an empty result set.
}

const recordsById = new Map(manifest.records.map((record) => [record.id, record]))
const completed = new Map(results.map((result) => {
  const record = recordsById.get(result.id)
  const refreshed = {
    ...result,
    ...record,
    correct: Boolean(!result.error && record?.acceptedCategories.includes(result.prediction?.category)),
  }
  return [result.id, refreshed]
}))
const pending = manifest.records.filter((record) => !completed.has(record.id))
console.log(`Gemini model: ${config.GEMINI_MODEL}`)
console.log(`Evaluation progress: ${completed.size}/${manifest.totalImages}; pending: ${pending.length}`)

async function saveResults() {
  results = manifest.records.map((record) => completed.get(record.id)).filter(Boolean)
  await writeFile(resultsPath, `${JSON.stringify({ model: config.GEMINI_MODEL, results }, null, 2)}\n`)
}

for (const [index, record] of pending.entries()) {
  const startedAt = performance.now()
  try {
    const buffer = await readFile(path.join(evaluationRoot, record.image))
    const prediction = await classifyImage({ buffer, mimetype: 'image/jpeg' })
    const latencyMs = Math.round(performance.now() - startedAt)
    const correct = record.acceptedCategories.includes(prediction.category)
    completed.set(record.id, {
      ...record,
      prediction,
      correct,
      latencyMs,
      error: null,
    })
    console.log(`[${completed.size}/${manifest.totalImages}] ${record.id}: ${prediction.category} ${correct ? '✓' : '✗'} (${latencyMs} ms)`)
  } catch (error) {
    const latencyMs = Math.round(performance.now() - startedAt)
    completed.set(record.id, {
      ...record,
      prediction: null,
      correct: false,
      latencyMs,
      error: error.message || 'Unknown evaluation error',
    })
    console.log(`[${completed.size}/${manifest.totalImages}] ${record.id}: ERROR ${error.message} (${latencyMs} ms)`)
  }
  await saveResults()
  if (index < pending.length - 1) await new Promise((resolve) => setTimeout(resolve, 350))
}

await saveResults()
const successful = results.filter((result) => !result.error)
const correct = successful.filter((result) => result.correct)
const byGroup = {}
for (const group of new Set(results.map((result) => result.labelGroup))) {
  const groupResults = results.filter((result) => result.labelGroup === group)
  const groupSuccessful = groupResults.filter((result) => !result.error)
  const groupCorrect = groupSuccessful.filter((result) => result.correct)
  byGroup[group] = {
    total: groupResults.length,
    successful: groupSuccessful.length,
    correct: groupCorrect.length,
    accuracy: groupSuccessful.length ? Number((groupCorrect.length / groupSuccessful.length).toFixed(4)) : null,
  }
}

const summary = {
  model: config.GEMINI_MODEL,
  total: results.length,
  successful: successful.length,
  failed: results.length - successful.length,
  correct: correct.length,
  accuracy: successful.length ? Number((correct.length / successful.length).toFixed(4)) : null,
  failureRate: results.length ? Number(((results.length - successful.length) / results.length).toFixed(4)) : null,
  averageLatencyMs: successful.length
    ? Math.round(successful.reduce((sum, result) => sum + result.latencyMs, 0) / successful.length)
    : null,
  averageConfidence: successful.length
    ? Number((successful.reduce((sum, result) => sum + result.prediction.confidence, 0) / successful.length).toFixed(4))
    : null,
  byGroup,
}

await writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`)

const csvEscape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
const csvRows = [
  ['id', 'label_group', 'accepted_categories', 'predicted_category', 'severity', 'confidence', 'correct', 'latency_ms', 'reason', 'error'],
  ...results.map((result) => [
    result.id,
    result.labelGroup,
    result.acceptedCategories.join('|'),
    result.prediction?.category,
    result.prediction?.severity,
    result.prediction?.confidence,
    result.correct,
    result.latencyMs,
    result.prediction?.reason,
    result.error,
  ]),
]
await writeFile(csvPath, `${csvRows.map((row) => row.map(csvEscape).join(',')).join('\n')}\n`)

const mistakes = results.filter((result) => !result.correct)
const groupRows = Object.entries(byGroup)
  .map(([group, metrics]) => `| ${group} | ${metrics.correct}/${metrics.successful} | ${metrics.accuracy === null ? 'N/A' : `${(metrics.accuracy * 100).toFixed(2)}%`} |`)
  .join('\n')
const mistakeRows = mistakes.length
  ? mistakes.map((result) => `| ${result.id} | ${result.acceptedCategories.join(' or ')} | ${result.prediction?.category || 'API error'} | ${result.prediction?.confidence ?? 'N/A'} |`).join('\n')
  : '| None | — | — | — |'

await writeFile(reportPath, `# Gemini Civic-Issue Classification Evaluation

## Results

- Model: \`${summary.model}\`
- Dataset: ${summary.total} labelled images
- Successful API responses: ${summary.successful}/${summary.total}
- Correct classifications: ${summary.correct}/${summary.successful}
- Accuracy: **${(summary.accuracy * 100).toFixed(2)}%**
- API failure rate: **${(summary.failureRate * 100).toFixed(2)}%**
- Average latency: **${(summary.averageLatencyMs / 1000).toFixed(3)} seconds**
- Average model confidence: **${(summary.averageConfidence * 100).toFixed(2)}%**

## Accuracy by label group

| Label group | Correct | Accuracy |
|---|---:|---:|
${groupRows}

## Misclassifications

| Image | Accepted category | Prediction | Confidence |
|---|---|---|---:|
${mistakeRows}

## Methodology

Every image was sent independently through the same \`classifyImage\` function used by the CivicPulse backend. The evaluator saved the predicted category, severity, confidence, reason, latency, correctness, and API error after every request. The supplied dataset follows the product's grouped classes for \`pothole\`/\`road_damage\`, \`garbage_overflow\`/\`illegal_dumping\`, and \`waterlogging\`/\`sewage\`. Indoor and unusably blurry images are expected to return \`other\`. One audited traffic-signal image is also \`other\` because traffic signals are outside the supported taxonomy.

Severity is recorded in \`results.csv\`, but severity accuracy is not claimed because the supplied dataset does not contain independently assigned ground-truth severity scores.
`)
console.log(JSON.stringify(summary, null, 2))
