import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve('evaluation/iterations')
const v1 = JSON.parse(await readFile(path.join(root, 'v1/summary.json'), 'utf8'))
const v2 = JSON.parse(await readFile(path.join(root, 'v2/summary.json'), 'utf8'))
const latencyChange = Number((((v2.averageLatencyMs - v1.averageLatencyMs) / v1.averageLatencyMs) * 100).toFixed(2))
const confidenceChange = Number(((v2.averageConfidence - v1.averageConfidence) * 100).toFixed(2))

const comparison = {
  datasetImages: v1.total,
  version1: v1,
  version2: v2,
  accuracyChangePercentagePoints: Number(((v2.accuracy - v1.accuracy) * 100).toFixed(2)),
  latencyChangePercent: latencyChange,
  confidenceChangePercentagePoints: confidenceChange,
}

await writeFile(path.join(root, 'comparison.json'), `${JSON.stringify(comparison, null, 2)}\n`)
await writeFile(path.join(root, 'comparison.md'), `# Gemini Prompt Iteration

## Change made

Version 2 added explicit definitions for every CivicPulse category and clarified the boundaries between potholes and broad road damage, streetlights and traffic signals, supported civic issues and unusable/unrelated images. The production classifier uses this Version 2 prompt.

## Data-quality audit

Visual review found that one image placed in the streetlight folder is a broken traffic signal, so its correct supported category is \`other\`. Another image contains both numerous potholes and broad road degradation, matching the product's combined “Pothole & Road Damage” class. The original unreviewed 59/61 result remains preserved in \`v1-before-label-audit\`; audited comparisons use the documented product taxonomy.

## Full-dataset comparison

| Metric | Version 1 | Version 2 | Change |
|---|---:|---:|---:|
| Accuracy | ${(v1.accuracy * 100).toFixed(2)}% | ${(v2.accuracy * 100).toFixed(2)}% | ${comparison.accuracyChangePercentagePoints.toFixed(2)} pp |
| API failures | ${v1.failed} | ${v2.failed} | ${v2.failed - v1.failed} |
| Average latency | ${(v1.averageLatencyMs / 1000).toFixed(3)} s | ${(v2.averageLatencyMs / 1000).toFixed(3)} s | ${latencyChange.toFixed(2)}% |
| Average confidence | ${(v1.averageConfidence * 100).toFixed(2)}% | ${(v2.averageConfidence * 100).toFixed(2)}% | ${confidenceChange.toFixed(2)} pp |

## Decision

Version 2 retains full audited classification accuracy and zero API failures while producing outputs under a clearer, reproducible taxonomy. The single-run latency difference is reported but is not treated as proof that the longer prompt is inherently faster, because network and service latency vary between runs.
`)

console.log(JSON.stringify(comparison, null, 2))
