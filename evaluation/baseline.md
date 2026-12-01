# Gemini vs Non-AI Baseline

## Method

The baseline predicts `other` for every image. This is the strongest constant classifier for the supplied dataset because `other` is accepted for the 20 invalid indoor/blurry images and one audited traffic-signal image. It does not inspect image pixels, filenames, folders, or ground-truth labels at prediction time.

## Results

| Method | Correct | Accuracy |
|---|---:|---:|
| Majority baseline | 21/61 | 34.43% |
| Gemini | 61/61 | 100.00% |

Gemini improves accuracy by **65.57 percentage points** and achieves **2.9×** the baseline accuracy on this dataset.

## Interpretation

The comparison shows that the classifier is using image content rather than succeeding only because of class frequency. It remains a prototype-dataset result, not a universal real-world accuracy claim.
