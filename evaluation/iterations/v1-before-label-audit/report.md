# Gemini Civic-Issue Classification Evaluation

## Results

- Model: `gemini-flash-lite-latest`
- Dataset: 61 labelled images
- Successful API responses: 61/61
- Correct classifications: 59/61
- Accuracy: **96.72%**
- API failure rate: **0.00%**
- Average latency: **2.806 seconds**
- Average model confidence: **67.49%**

## Accuracy by label group

| Label group | Correct | Accuracy |
|---|---:|---:|
| pothole | 10/11 | 90.91% |
| streetlight | 9/10 | 90.00% |
| garbage_or_dumping | 10/10 | 100.00% |
| waterlogging_or_sewage | 10/10 | 100.00% |
| invalid_indoor | 10/10 | 100.00% |
| invalid_blur | 10/10 | 100.00% |

## Misclassifications

| Image | Accepted category | Prediction | Confidence |
|---|---|---|---:|
| pothole-11 | pothole | road_damage | 1 |
| streetlight-08 | streetlight | other | 0.95 |

## Methodology

Every image was sent independently through the same `classifyImage` function used by the CivicPulse backend. The evaluator saved the predicted category, severity, confidence, reason, latency, correctness, and API error after every request. The supplied dataset treats `garbage_overflow`/`illegal_dumping` and `waterlogging`/`sewage` as equivalent grouped labels. Indoor and unusably blurry images are expected to return `other`.

Severity is recorded in `results.csv`, but severity accuracy is not claimed because the supplied dataset does not contain independently assigned ground-truth severity scores.
