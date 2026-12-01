# CivicPulse AI.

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
| GET | `/api/accountability/templates` | Public | Read accountability message templates |
| POST | `/api/issues/:id/share` | Public (rate-limited) | Track social share clicks by platform |
| GET | `/share/issue/:id` | Public (rate-limited) | Open Graph / Twitter share card + redirect |
| GET | `/share/issue/:id/image` | Public (rate-limited) | Serve issue photo for native share / download |

Photos are multipart form data using field name `photo`. Storage is private and the API returns short-lived signed URLs. Backend secrets must never use a `VITE_` prefix or be committed.

## Accountability Message & Social Share

Unresolved issues (`status !== 'closed'`) open for at least `ACCOUNTABILITY_THRESHOLD_DAYS` days (default `2`) are marked `isOverdue: true` with server-computed `daysPending` and flagged idempotently by a daily `node-cron` job (`overdue_since`).

- **Environment variables** (root `.env`):
  - `ACCOUNTABILITY_THRESHOLD_DAYS` (optional integer, default `2`) — days open before an unresolved issue becomes overdue.
  - `PUBLIC_BASE_URL` (optional URL, e.g. `https://civicpulse.example.com`) — base URL used for canonical `og:url` and redirect links on `/share/issue/:id`.
- **Editing message templates**:
  - Edit [src/config/accountability-templates.json](src/config/accountability-templates.json) to customize wording or add languages (`en`, `kn`, `hi`) without code changes.
  - Supported placeholders: `{daysPending}`, `{wardName}`, `{inchargeName}`, `{inchargeDesignation}`.
  - Keep templates factual and civil, referencing only public designation and name (never private contact details).
