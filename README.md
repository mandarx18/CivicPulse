# CivicPulse AI

CivicPulse combines a React/Vite citizen application with a Node.js API for civic-issue reporting, Gemini classification, 50 m duplicate merging, priority ranking, worker assignment, and proof-of-resolution verification.

## Local setup

Use the single ignored `.env` at the repository root. The production-style command builds React and serves both the website and API from one Express process.

For development, one command starts both watch servers:

```bash
npm run dev
```

- Vite frontend: `http://localhost:5173`
- Express API: `http://localhost:5001/api`
- Vite automatically proxies `/api` requests to Express.
- Other devices on the same Wi-Fi can open `http://YOUR_COMPUTER_IP:5173`.
- Allow Node.js through the host computer's firewall when prompted. Live camera and precise GPS require HTTPS in most mobile browsers; manual photo/location fallbacks remain available over LAN HTTP.

```bash
npm install
npm install --prefix frontend
npm run start:all
```

- Website: `http://localhost:5001`
- API: `http://localhost:5001/api`

Run [`supabase/setup.sql`](supabase/setup.sql) once in the Supabase SQL Editor. Set only the first Clerk user's `publicMetadata.role` to `admin`; after bootstrap, roles are managed through the admin API.

## API routes

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Health check |
| GET | `/api/me` | Signed in | Current role |
| POST | `/api/reports/analyze` | Public / signed in | Analyze photo and nearby duplicates |
| POST | `/api/reports` | Public / citizen | Submit and classify report |
| GET | `/api/reports/track/:token` | Ticket holder | Track report |
| GET | `/api/reports/mine` | Citizen | Citizen reports |
| GET | `/api/admin/issues` | Admin | Ranked queue |
| GET | `/api/admin/users` | Admin | Clerk users and roles |
| PATCH | `/api/admin/users/:clerkUserId/role` | Admin | Assign role |
| POST | `/api/admin/issues/:id/assign` | Admin | Assign worker |
| GET | `/api/worker/tasks` | Worker | Assigned tasks |
| POST | `/api/worker/tasks/:id/start` | Worker | Start task |
| POST | `/api/worker/tasks/:id/verify` | Worker | Upload proof of resolution |

Photos are multipart form data using field name `photo`. Storage is private and the API returns short-lived signed URLs. Backend secrets must never use a `VITE_` prefix or be committed.
