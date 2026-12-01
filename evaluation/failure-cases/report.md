# CivicPulse Difficult and Failure-Case Testing

## Automated application tests

| Case | Expected behavior | Result |
|---|---|---|
| API health check | Service remains available | PASS |
| Admin API without token | HTTP 401 | PASS |
| Worker API without token | HTTP 401 | PASS |
| Missing report photo | HTTP 400; photo required | PASS |
| Latitude outside valid range | HTTP 400 before calling AI | PASS |
| Unsupported text upload | HTTP 400; JPEG/PNG/WebP only | PASS |
| Unknown API route | Structured HTTP 404 | PASS |
| Gemini/API analysis failure | Manual mode; no category or fabricated confidence | PASS |
| Identical GPS points | Zero distance | PASS |
| Nearby coordinates | Inside 50 m duplicate boundary | PASS |
| Distant coordinates | Outside 50 m duplicate boundary | PASS |
| Priority-score limits | Weighted score and cap enforced | PASS |

Result: **12/12 automated tests passed**.

## Image robustness

- 10/10 unrelated indoor images returned `other`.
- 10/10 unusably blurry images returned `other`.
- The audited broken traffic-signal image returned `other`, because traffic signals are outside the supported taxonomy.

## Proof-of-resolution abuse tests

| Case | Expected | Result |
|---|---|---|
| Worker submits the exact original pothole photo as the after-photo | Same place; not resolved | PASS |
| Worker submits an unrelated indoor photo as the after-photo | Different place; not resolved | PASS |

Gemini returned confidence `1.0` for both abuse cases and provided the correct rejection reason. Raw output is stored in `verification.json`.

## Scope

These results demonstrate prototype robustness for the listed cases. They do not guarantee detection of every adversarial image, GPS spoof, or real-world evidence manipulation. CivicPulse therefore keeps the AI verdict advisory and preserves human/admin review.
