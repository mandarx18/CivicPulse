# CivicPulse Backend

Node.js API for civic-issue reporting, AI classification, duplicate merging, priority ranking, worker assignment, and proof-of-resolution verification.

## Setup

1. Run [`supabase/setup.sql`](supabase/setup.sql) in the Supabase SQL Editor.
2. Set only the first user's Clerk `publicMetadata.role` to `admin` as a one-time bootstrap. After that, assign all roles from the admin dashboard through the API. Worker/admin metadata may also contain `ward` and `phone`.
3. Run `npm install`, then `npm run dev`.
4. Send Clerk session tokens as `Authorization: Bearer <token>`.

The API runs at `http://localhost:5000/api`. Photos use multipart form data with field name `photo`.

## Routes

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Health check |
| GET | `/api/me` | Any signed-in user | Current user and dashboard role |
| POST | `/api/reports` | Public / citizen | Submit and classify a report |
| GET | `/api/reports/track/:token` | Public with ticket | Track one report |
| GET | `/api/reports/mine` | Citizen | Citizen's reports |
| GET | `/api/admin/issues` | Admin | Ranked issue queue |
| GET | `/api/admin/users` | Admin | List Clerk users and assigned roles |
| PATCH | `/api/admin/users/:clerkUserId/role` | Admin | Set a user's Clerk metadata role |
| PATCH | `/api/admin/issues/:id/classification` | Admin | Correct an AI label |
| GET | `/api/admin/workers` | Admin | List workers |
| POST | `/api/admin/issues/:id/assign` | Admin | Assign a worker |
| GET | `/api/admin/audit` | Admin | Status audit log |
| GET | `/api/worker/tasks` | Worker | Assigned tasks |
| POST | `/api/worker/tasks/:id/start` | Worker | Start a task |
| POST | `/api/worker/tasks/:id/verify` | Worker | Upload after-photo and verify |

### Submit report fields

`photo`, `lat`, `lng`, `description` (optional), `deviceHash`, `gpsAccuracy` (optional).

### Verify task fields

`photo`, `lat`, `lng`.

The storage bucket is private; the backend returns short-lived signed photo URLs. The Supabase service-role key and Gemini/Clerk secrets must never be sent to the frontend.
