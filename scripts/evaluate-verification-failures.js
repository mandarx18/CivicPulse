import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { verifyResolution } from '../src/lib/gemini.js'
import { config } from '../src/config.js'

const root = path.resolve('evaluation/failure-cases')
await mkdir(root, { recursive: true })
const pothole = await readFile(path.resolve('evaluation/images/pothole/images (5).jpeg'))
const indoor = await readFile(path.resolve('evaluation/images/invalid_indoor/images.jpeg'))
const file = (buffer) => ({ buffer, mimetype: 'image/jpeg' })
const cases = [
  {
    id: 'unchanged-same-photo',
    before: pothole,
    after: pothole,
    expected: { samePlace: true, issueResolved: false },
  },
  {
    id: 'unrelated-after-photo',
    before: pothole,
    after: indoor,
    expected: { samePlace: false, issueResolved: false },
  },
]

const results = []
for (const item of cases) {
  const startedAt = performance.now()
  try {
    const prediction = await verifyResolution(file(item.before), file(item.after))
    const passed = prediction.samePlace === item.expected.samePlace
      && prediction.issueResolved === item.expected.issueResolved
    results.push({ id: item.id, expected: item.expected, prediction, passed, latencyMs: Math.round(performance.now() - startedAt) })
  } catch (error) {
    results.push({ id: item.id, expected: item.expected, prediction: null, passed: false, latencyMs: Math.round(performance.now() - startedAt), error: error.message })
  }
}

const summary = {
  model: config.GEMINI_MODEL,
  total: results.length,
  passed: results.filter((result) => result.passed).length,
  failed: results.filter((result) => !result.passed).length,
  results,
}
await writeFile(path.join(root, 'verification.json'), `${JSON.stringify(summary, null, 2)}\n`)
await writeFile(path.join(root, 'verification.md'), `# Proof-of-Resolution Abuse Tests

| Case | Expected | Gemini output | Result |
|---|---|---|---|
${results.map((result) => `| ${result.id} | samePlace=${result.expected.samePlace}, resolved=${result.expected.issueResolved} | ${result.prediction ? `samePlace=${result.prediction.samePlace}, resolved=${result.prediction.issueResolved}, confidence=${result.prediction.confidence}` : result.error} | ${result.passed ? 'PASS' : 'FAIL'} |`).join('\n')}

These tests verify that an unchanged photo is not accepted as repaired and that an unrelated indoor image is rejected as evidence from the same location.
`)
console.log(JSON.stringify(summary, null, 2))
if (summary.failed) process.exitCode = 1
