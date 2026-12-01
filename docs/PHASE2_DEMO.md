# CivicPulse Phase 2 Demo and Judge Talk Track

## Five-minute live demo

### 0:00–0:35 — Problem and solution

“Municipal complaints are often duplicated, poorly classified and difficult to verify. CivicPulse turns a citizen photo and GPS check-in into a structured, prioritized issue, routes it to an accountable worker and checks repair evidence.”

### 0:35–1:30 — Citizen workflow

1. Sign in as a citizen.
2. Capture/upload a civic-issue photo.
3. Capture GPS or place the manual map pin.
4. Select **Analyze Photo & Check Duplicates**.
5. Show category, severity, confidence, explanation and nearby duplicate result.
6. Submit and show the tracking code/status page.

Say: “The image is private in Supabase Storage; the database stores only its path plus the report metadata.”

### 1:30–2:20 — Admin workflow

1. Sign in as admin.
2. Show the ranked issue queue.
3. Explain the 40:30:30 priority formula: severity, report count and waiting time.
4. Open the citizen evidence.
5. Correct classification if necessary.
6. Assign a real Clerk worker.

### 2:20–3:05 — Worker workflow

1. Sign in as the assigned worker.
2. Show that only assigned tasks are visible.
3. Start the task.
4. Upload repair evidence and coordinates.
5. Show the advisory same-place/resolution verdict.

### 3:05–3:45 — Measured AI evidence

“We tested the same production classifier on 61 labelled images. The audited grouped-taxonomy result was 61/61, with zero API failures, 2.519 seconds average latency and 88.84% average model confidence. A non-AI majority baseline achieved 21/61, or 34.43%. We preserve the original pre-audit result and disclose that this is a small prototype dataset, not universal accuracy.”

Show `evaluation/report.md`, `evaluation/baseline.md` and `evaluation/iterations/comparison.md`.

### 3:45–4:25 — Robustness and responsible AI

“Twelve automated application tests passed. Gemini also rejected an unchanged repair photo and an unrelated indoor after-photo. When AI is unavailable, the app switches to manual mode without inventing a category or confidence. Officers retain override and review authority.”

### 4:25–5:00 — Impact and scalability

“CivicPulse reduces duplicate queues, prioritizes urgent issues, makes assignment traceable and connects closure to evidence. Next steps are a larger municipal dataset, calibrated confidence thresholds, retention policy, HTTPS deployment and ward-level load testing.”

## Demo fallback plan

- Keep one previously created complaint ready in every dashboard.
- Keep the evaluation reports open locally if Gemini or internet access fails.
- Show manual AI fallback as an intentional resilience feature.
- Keep screenshots of citizen submission, admin assignment, worker task and verification.
- Never expose `.env`, API keys, Clerk secrets or Supabase service credentials.

## Common judge questions

### Why Gemini?

It provides image understanding and structured JSON output at low latency and is integrated into the complete pipeline. We selected it based on measured results rather than chatbot reputation.

### Is the model trained by your team?

No. We use Gemini as a multimodal foundation model with a constrained taxonomy and structured schema. Our contribution is the civic workflow, prompt/taxonomy design, duplicate logic, prioritization, security, evaluation and human oversight.

### How do you prove the result?

The repository contains all 61 images, fixed labels, raw JSON responses, CSV output, timing, evaluation scripts, original and iterated runs, baseline comparison and Git history.

### Why is the audited result 100%?

The original strict-folder result was 59/61. Audit showed one mislabeled traffic signal and one image matching the product's combined pothole/road-damage class. Both changes are documented and the original files remain preserved. The result applies only to this small grouped-label dataset.

### What happens when AI is wrong?

The admin can correct classification and severity, low-confidence output is reviewable, and the AI verification verdict is advisory. The system preserves evidence and status history.

### How is privacy protected?

Images are private, accessed through short-lived signed URLs, and backend secrets never reach the browser. Roles are checked on protected API routes. No facial recognition is used.

### How will it scale?

Move to managed HTTPS deployment, expand database indexes and queues, use background AI jobs, add ward/department partitioning, monitor per-category performance and establish retention/deletion operations.
