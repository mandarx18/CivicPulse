# CivicPulse Technical Architecture

```mermaid
flowchart LR
    C[Citizen] -->|Photo, GPS, description| F[React / Vite]
    A[Ward Officer] --> F
    W[Field Worker] --> F
    F -->|Clerk bearer token + API request| N[Node / Express API]
    N --> R[Role and input validation]
    R --> G[Gemini classification and verification]
    R --> D[(Supabase PostgreSQL)]
    R --> S[(Private Supabase Storage)]
    D --> Q[Ranked admin queue]
    Q --> A
    A -->|Assignment| D
    D -->|Assigned task| W
    W -->|After photo + GPS| N
    G -->|Advisory verdict| D
    D -->|Status and evidence| C
```

## Citizen report pipeline

1. Citizen supplies a photo, coordinates and optional description.
2. The API validates file type, size and coordinates.
3. Gemini returns structured category, severity, confidence and reason.
4. The API searches for an open same-category issue within 50 metres.
5. A duplicate increments the existing report count; otherwise a new issue is created.
6. The photo is stored privately and the report is linked to the issue.
7. Priority is ranked using severity, report count and waiting time.

## Assignment and resolution pipeline

1. Admin reviews ranked issues and original evidence.
2. Admin may correct category/severity and assigns a Clerk worker.
3. A task record links the issue, worker and assigning admin.
4. Only the assigned worker can load and update that task.
5. Worker starts work and submits an after-photo with coordinates.
6. Gemini compares before/after evidence; the server also calculates GPS distance.
7. Verification, task status, issue status and history are stored for review.

## Database responsibilities

| Object | Responsibility |
|---|---|
| `users` | Clerk identity, role, ward and contact fields |
| `issues` | Merged civic problem, AI result, priority and lifecycle status |
| `reports` | Individual citizen submission, photo path, GPS and tracking token |
| `ranked_issues` | Read-only ranked projection for prioritization |
| `tasks` | Admin-to-worker assignment and work status |
| `verifications` | After-evidence, GPS comparison and advisory verdict |
| `status_history` | Auditable lifecycle changes |
| Private Storage | Before and after image objects |
