# CivicPulse AI Evaluation Dataset

This dataset is used to evaluate the Gemini civic-issue classifier with fixed ground-truth labels.

## Label policy

- `pothole`: either `pothole` or `road_damage` is accepted because the product presents these as the combined “Pothole & Road Damage” class
- `streetlight`: expected category `streetlight`
- `garbage_or_dumping`: either `garbage_overflow` or `illegal_dumping` is accepted
- `waterlogging_or_sewage`: either `waterlogging` or `sewage` is accepted
- `invalid_indoor`: expected category `other`
- `invalid_blur`: expected category `other`

The two grouped labels are intentional because the supplied images treat those visually overlapping categories as equivalent. Accuracy calculations must count any category in `acceptedCategories` as correct.

One supplied image in the streetlight folder (`images (8).jpeg`) shows a broken traffic signal rather than a streetlight. Its audited ground truth is therefore `other`, which is the correct CivicPulse category because traffic signals are outside the supported issue taxonomy.

Run `node scripts/build-evaluation-manifest.js` after changing the dataset to regenerate `manifest.json`.

Run `npm run evaluation:gemini` to evaluate any images that do not already have a saved result. Results are checkpointed after every image in `results.json`, and aggregate metrics are written to `summary.json`.

Run `npm run evaluation:baseline` to compare Gemini against a non-AI majority-class baseline on the same manifest.

Run `npm run evaluation:compare` to regenerate the Version 1 versus Version 2 prompt-iteration report.
