# CivicPulse AI

**Team Code Breakers** (`26NGB20015`) · Next Gen Buildathon Chapter 2 · Domain 02

CivicPulse AI links citizen civic issue reporting, local CLIP classification, 50m Haversine + visual duplicate grouping, deterministic `40:30:30` priority ranking, and AI-assisted Proof-of-Resolution into one accountable municipal workflow.

## Frontend Quick Start

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### Authentication (`@clerk/react`)
- Set `VITE_CLERK_PUBLISHABLE_KEY` in `frontend/.env` to enable live Clerk `<SignIn />` and `<SignUp />` components on `/sign-in` and `/sign-up`.
- Without `VITE_CLERK_PUBLISHABLE_KEY`, the landing page and `/sign-in` / `/sign-up` routes run in **Local Preview Mode** so you can inspect the UI and role flows immediately.

## Routes Implemented
- `/` — CivicPulse AI landing page (with **Log In** & **Sign Up** actions, interactive `40:30:30` priority formula preview, 6-step workflow, role portals, and security/AI architecture overview)
- `/sign-in/*`, `/sign-up/*` — Clerk authentication routes (with accessible local preview fallback)
- `/report`, `/my-issues`, `/admin`, `/worker` — Role portal route shells aligned with the PRD API contract
