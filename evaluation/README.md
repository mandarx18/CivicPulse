# CivicPulse AI Evaluation Dataset

This dataset is used to evaluate the Gemini civic-issue classifier with fixed ground-truth labels.

## Label policy

- `pothole`: expected category `pothole`
- `streetlight`: expected category `streetlight`
- `garbage_or_dumping`: either `garbage_overflow` or `illegal_dumping` is accepted
- `waterlogging_or_sewage`: either `waterlogging` or `sewage` is accepted
- `invalid_indoor`: expected category `other`
- `invalid_blur`: expected category `other`

The two grouped labels are intentional because the supplied images treat those visually overlapping categories as equivalent. Accuracy calculations must count any category in `acceptedCategories` as correct.

Run `node scripts/build-evaluation-manifest.js` after changing the dataset to regenerate `manifest.json`.

Run `npm run evaluation:gemini` to evaluate any images that do not already have a saved result. Results are checkpointed after every image in `results.json`, and aggregate metrics are written to `summary.json`.

Run `npm run evaluation:baseline` to compare Gemini against a non-AI majority-class baseline on the same manifest.
