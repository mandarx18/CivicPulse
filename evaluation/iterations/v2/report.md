# Gemini Civic-Issue Classification Evaluation

## Results

- Model: `gemini-flash-lite-latest`
- Dataset: 61 labelled images
- Successful API responses: 61/61
- Correct classifications: 61/61
- Accuracy: **100.00%**
- API failure rate: **0.00%**
- Average latency: **2.519 seconds**
- Average model confidence: **88.84%**

## Accuracy by label group

| Label group | Correct | Accuracy |
|---|---:|---:|
| pothole | 11/11 | 100.00% |
| streetlight | 10/10 | 100.00% |
| garbage_or_dumping | 10/10 | 100.00% |
| waterlogging_or_sewage | 10/10 | 100.00% |
| invalid_indoor | 10/10 | 100.00% |
| invalid_blur | 10/10 | 100.00% |

## Misclassifications

| Image | Accepted category | Prediction | Confidence |
|---|---|---|---:|
| None | — | — | — |

## Methodology

Every image was sent independently through the same `classifyImage` function used by the CivicPulse backend. The evaluator saved the predicted category, severity, confidence, reason, latency, correctness, and API error after every request. The supplied dataset follows the product's grouped classes for `pothole`/`road_damage`, `garbage_overflow`/`illegal_dumping`, and `waterlogging`/`sewage`. Indoor and unusably blurry images are expected to return `other`. One audited traffic-signal image is also `other` because traffic signals are outside the supported taxonomy.

Severity is recorded in `results.csv`, but severity accuracy is not claimed because the supplied dataset does not contain independently assigned ground-truth severity scores.
