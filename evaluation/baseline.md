# Gemini vs Non-AI Baseline

## Method

The baseline predicts `other` for every image. This is the strongest constant classifier for the supplied dataset because `other` is accepted for the 20 invalid indoor/blurry images. It does not inspect image pixels, filenames, folders, or ground-truth labels at prediction time.

## Results

| Method | Correct | Accuracy |
|---|---:|---:|
| Majority baseline | 20/61 | 32.79% |
| Gemini | 59/61 | 96.72% |

Gemini improves accuracy by **63.93 percentage points** and achieves **2.95×** the baseline accuracy on this dataset.

## Interpretation

The comparison shows that the classifier is using image content rather than succeeding only because of class frequency. It remains a prototype-dataset result, not a universal real-world accuracy claim.
