import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve('evaluation')
const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'))
const gemini = JSON.parse(await readFile(path.join(root, 'summary.json'), 'utf8'))
const baselinePrediction = 'other'

const correctRecords = manifest.records.filter((record) =>
  record.acceptedCategories.includes(baselinePrediction),
)
const accuracy = correctRecords.length / manifest.totalImages
const comparison = {
  methodology: 'Majority-class baseline: predict "other" for every image without inspecting pixels, filenames, or folders.',
  totalImages: manifest.totalImages,
  baseline: {
    prediction: baselinePrediction,
    correct: correctRecords.length,
    accuracy: Number(accuracy.toFixed(4)),
  },
  gemini: {
    correct: gemini.correct,
    accuracy: gemini.accuracy,
  },
  improvementPercentagePoints: Number(((gemini.accuracy - accuracy) * 100).toFixed(2)),
  accuracyMultiplier: Number((gemini.accuracy / accuracy).toFixed(2)),
}

await writeFile(path.join(root, 'baseline.json'), `${JSON.stringify(comparison, null, 2)}\n`)
await writeFile(path.join(root, 'baseline.md'), `# Gemini vs Non-AI Baseline

## Method

The baseline predicts \`other\` for every image. This is the strongest constant classifier for the supplied dataset because \`other\` is accepted for the 20 invalid indoor/blurry images and one audited traffic-signal image. It does not inspect image pixels, filenames, folders, or ground-truth labels at prediction time.

## Results

| Method | Correct | Accuracy |
|---|---:|---:|
| Majority baseline | ${comparison.baseline.correct}/${comparison.totalImages} | ${(comparison.baseline.accuracy * 100).toFixed(2)}% |
| Gemini | ${comparison.gemini.correct}/${comparison.totalImages} | ${(comparison.gemini.accuracy * 100).toFixed(2)}% |

Gemini improves accuracy by **${comparison.improvementPercentagePoints} percentage points** and achieves **${comparison.accuracyMultiplier}×** the baseline accuracy on this dataset.

## Interpretation

The comparison shows that the classifier is using image content rather than succeeding only because of class frequency. It remains a prototype-dataset result, not a universal real-world accuracy claim.
`)

console.log(JSON.stringify(comparison, null, 2))
