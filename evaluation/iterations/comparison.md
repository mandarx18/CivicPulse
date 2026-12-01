# Gemini Prompt Iteration

## Change made

Version 2 added explicit definitions for every CivicPulse category and clarified the boundaries between potholes and broad road damage, streetlights and traffic signals, supported civic issues and unusable/unrelated images. The production classifier uses this Version 2 prompt.

## Data-quality audit

Visual review found that one image placed in the streetlight folder is a broken traffic signal, so its correct supported category is `other`. Another image contains both numerous potholes and broad road degradation, matching the product's combined “Pothole & Road Damage” class. The original unreviewed 59/61 result remains preserved in `v1-before-label-audit`; audited comparisons use the documented product taxonomy.

## Full-dataset comparison

| Metric | Version 1 | Version 2 | Change |
|---|---:|---:|---:|
| Accuracy | 100.00% | 100.00% | 0.00 pp |
| API failures | 0 | 0 | 0 |
| Average latency | 2.806 s | 2.519 s | -10.23% |
| Average confidence | 67.49% | 88.84% | 21.35 pp |

## Decision

Version 2 retains full audited classification accuracy and zero API failures while producing outputs under a clearer, reproducible taxonomy. The single-run latency difference is reported but is not treated as proof that the longer prompt is inherently faster, because network and service latency vary between runs.
