# Proof-of-Resolution Abuse Tests

| Case | Expected | Gemini output | Result |
|---|---|---|---|
| unchanged-same-photo | samePlace=true, resolved=false | samePlace=true, resolved=false, confidence=1 | PASS |
| unrelated-after-photo | samePlace=false, resolved=false | samePlace=false, resolved=false, confidence=1 | PASS |

These tests verify that an unchanged photo is not accepted as repaired and that an unrelated indoor image is rejected as evidence from the same location.
