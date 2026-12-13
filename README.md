# QueueFlow

**QueueFlow — Smart Queues. Less Waiting. Better Service.**

QueueFlow is a multi-tenant, multi-industry Smart Digital Queue and Appointment Management platform built for **HACKINNOVATE 2026**. It replaces crowded physical lines with instant digital tokens, live queue position tracking, dynamic waiting-time estimates, and role-based counter operations.

---

## Project Introduction & Context

- **Hackathon:** HACKINNOVATE 2026 (PS 1.11 — Smart Digital Queue and Appointment Management)
- **Primary Demo Domain:** Hospitals & Clinics (OPD consultations, diagnostics, pharmacy desks)
- **Supported Industries:** Clinics, Hospitals, Salons, Parlours, Banks, Government Service Centers, and other counter-based service businesses (`BusinessType` enum)
- **Engineering Challenge Focus:** *Automatically update the queue when a token is cancelled or skipped* — ensuring remaining waiting customers immediately receive accurate queue positions and estimated waiting times without manual intervention.

---

## Problem Statement & Proposed Solution

### The Problem
- Physical waiting lines waste customer time and overcrowd reception areas.
- Customers have no visibility into how many visitors are ahead or how long their turn will take.
- Service desks struggle to balance counter throughput, missed turns, and visitor flow.
- Staff need an uncluttered workspace to call, complete, skip, or cancel tokens cleanly.

### The QueueFlow Solution
- **Multi-Tenant Organization Onboarding:** Businesses sign up via Clerk, register their organization (`/register-organization`), and configure services, counters, and staff in one workspace.
- **Digital Token Generation (`/book`):** Visitors choose an organization, service, and active counter, validate their details, and receive a unique daily token (`C<counterNumber>-<NNN>`) plus a tracking UUID.
- **Live Position & ETA Tracking (`/track`, `/track/[tokenId]`):** Customers view live status, queue position, currently called token, and dynamically computed estimated wait times—and can self-cancel eligible `WAITING` tokens using mobile verification.
- **Public Reception Display (`/queue`):** Large-screen board polling active counters, called tokens, and waiting lists per organization.
- **Staff & Admin Operations Console (`/dashboard`):** Protected workspace with KPI metrics, counter snapshots, **Call Next**, **Complete**, **Skip** (`WAITING` or `CALLED`), **Cancel**, counter status toggles, and admin service/counter/staff management.
- **Automatic Queue Recalculation:** Cancelling or skipping a token immediately excludes it from active FIFO ordering and updates remaining waiting positions and ETAs automatically.

---

## Key Features

- Multi-tenant data isolation by `organizationId` (`Organization`, `Staff`, `Service`, `Counter`, `Token`).
- Atomic per-counter daily sequential token numbering in `Asia/Kolkata` (IST) via PostgreSQL `DailyCounterSequence`.
- PostgreSQL row-level locking (`FOR UPDATE`) and partial unique index enforcing at most one `CALLED` token per counter per date.
- Customer self-cancellation (`POST /api/tokens/:id/cancel`) protected by Indian mobile ownership verification (`timingSafeEqual`) and IP rate limiting.
- Staff/Admin token skip for both `WAITING` and `CALLED` tokens (`POST /api/tokens/:id/skip`) with full `TokenEvent` audit trails.
- Fail-closed Clerk authentication middleware (`frontend/src/proxy.ts`) paired with backend Clerk session verification and PostgreSQL role checks (`ADMIN` vs `STAFF`).

---

## Workflows

### Customer Workflow
1. Visit `/` or `/book` (optionally scoped via `?org=<slug>`).
2. Select an active organization, service, and counter.
3. Enter full name and valid Indian mobile number (`/^(?:\+91)?[6-9]\d{9}$/`, optional spaces/hyphens) to generate a digital token (`POST /api/tokens`).
4. Open `/track/<token-uuid>` (or search by UUID / active display token) to monitor live queue position, currently called token, and ETA (polling every 7s while `WAITING` or `CALLED`).
5. Optionally cancel a `WAITING` token from `/track/<token-uuid>` by confirming the registered booking mobile number.

### Staff Workflow
1. Sign in via Clerk (`/sign-in` or `/login`) and open `/dashboard`.
2. View today's organization KPIs, active counters, and recent tokens table (with status/counter/service filters and pagination).
3. Click **Call Next** on an assigned (or any, for `ADMIN`) active counter to promote the oldest `WAITING` token (`FIFO`) to `CALLED`.
4. Click **Complete**, **Skip**, or **Cancel** on the `CALLED` token—or **Skip** / **Cancel** directly on `WAITING` tokens in the Recent Tokens table—updating remaining positions and ETAs automatically.

### Organization Admin Workflow
1. Register or sign in with Clerk (`/sign-up`), then complete onboarding at `/register-organization` (`POST /api/organizations/register`), creating the `Organization` and initial `ADMIN` `Staff` record atomically.
2. Open **Organization Setup** on `/dashboard` to edit organization details, add/toggle **Services**, create **Counters**, invite/add **Staff**, assign staff to counters, and manage roles.

---

## Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS v4, Lucide React |
| **Frontend Auth** | `@clerk/nextjs` (`^7.15.0`) + `@clerk/themes` |
| **Backend** | Node.js, Express `5.3.0`, TypeScript, Zod `4.6.7`, Helmet `9.0.0`, CORS `2.8.6` |
| **Backend Auth** | `@clerk/express` (`^2.1.109`) + database-backed `Staff` RBAC |
| **Database & ORM** | PostgreSQL (Neon), Prisma ORM `7.10.1` with `@prisma/adapter-pg` and `pg` |
| **Testing** | Node.js native test runner (`node:test` + `tsx`) |
| **Deployment** | Backend on Render (`https://hackinnovate-2026.onrender.com`), Frontend designed for Vercel, Database on Neon |

---

## System Architecture, Database & Queue Logic Summary

- **Architecture:** Modular monolith backend (`routes` → `controllers` → `services` + `validators` + `middleware`) serving a Next.js App Router frontend over REST/JSON. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **Database:** Seven Prisma models (`Organization`, `Staff`, `Service`, `Counter`, `Token`, `TokenEvent`, `DailyCounterSequence`) and three enums (`StaffRole`, `BusinessType`, `TokenStatus` with `CANCELLED`). See [docs/DATABASE.md](docs/DATABASE.md).
- **Authentication & Security:** Clerk verifies identity tokens; backend `requireStaff` and `requireAdmin` enforce DB-backed tenant and role membership; `POST /api/tokens` and `POST /api/tokens/:id/cancel` are rate-limited. Frontend `proxy.ts` fails closed (`503`) if Clerk keys are absent. See [docs/SECURITY.md](docs/SECURITY.md).
- **Queue Engine & Challenge Behavior:** Waiting positions and ETAs are computed dynamically from active `WAITING` tokens ordered by `(createdAt ASC, tokenNumber ASC)`. Cancelling or skipping any active token atomically records a `TokenEvent`, excludes it from active queries, and returns recalculated positions/ETAs. Calling the next token remains explicit via **Call Next**. See [docs/CHALLENGE.md](docs/CHALLENGE.md).

---

## Project Directory Structure

```text
HACKINNOVATE-2026/
├── README.md
├── CONTRIBUTING.md
├── docs/
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── CHALLENGE.md
│   ├── DATABASE.md
│   ├── DEPLOYMENT.md
│   ├── SECURITY.md
│   └── SETUP.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── prisma.config.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── src/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── scripts/
│   │   ├── services/
│   │   ├── utils/
│   │   └── validators/
│   └── tests/
└── frontend/
    ├── .env.example
    ├── eslint.config.mjs
    ├── next.config.ts
    ├── package.json
    └── src/
        ├── proxy.ts
        ├── app/
        ├── components/
        └── lib/
```

---

## Quick Local Setup

### Prerequisites
- Node.js (tested on Node 26.x; Node 20+ recommended) and npm
- PostgreSQL database (e.g. Neon) with `DATABASE_URL` and `DIRECT_URL`
- Clerk application (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`)

### 1. Environment Variables & Install

```bash
# Backend
cd backend
cp .env.example .env
npm ci
npm run prisma:generate
npx prisma migrate deploy

# Frontend
cd ../frontend
cp .env.example .env.local
npm ci
```

Fill in your Neon and Clerk credentials in `backend/.env` and `frontend/.env.local` (never commit `.env*` secret files). See [docs/SETUP.md](docs/SETUP.md) for the full environment variable reference.

### 2. Start Development Servers

```bash
# Terminal 1 — Backend (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:3000)
cd frontend
npm run dev
```

---

## Documentation Index

- **[docs/API.md](docs/API.md)** — Complete REST API specification (all 35 implemented endpoints)
- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System architecture, flows, and Mermaid diagrams
- **[docs/DATABASE.md](docs/DATABASE.md)** — Prisma 7 schema, constraints, indexes, and migrations
- **[docs/CHALLENGE.md](docs/CHALLENGE.md)** — Automatic queue recalculation on token cancel/skip
- **[docs/SECURITY.md](docs/SECURITY.md)** — Clerk auth, RBAC, tenant isolation, rate limits, CORS, privacy
- **[docs/SETUP.md](docs/SETUP.md)** — Detailed local setup, environment variables, and troubleshooting
- **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** — Render, Vercel, Neon, and Clerk production deployment guide
- **[CONTRIBUTING.md](CONTRIBUTING.md)** — Development workflow, coding conventions, and PR rules

---

## Testing & Verification

```bash
# Backend typecheck, build, and zero-DB unit tests
cd backend
npm run typecheck
npm run build
npx tsx --test tests/security-unit.test.ts tests/cancel-skip-unit.test.ts

# Backend full PostgreSQL integration suite (ONLY run against a dedicated non-production test DB!)
# npm test

# Frontend checks
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## Deployment Summary

- **Verified Backend Deployment:** `https://hackinnovate-2026.onrender.com` (`GET /api/health` active)
- **Database:** Neon PostgreSQL (`DATABASE_URL` pooled + `DIRECT_URL` for Prisma CLI migrations)
- **Frontend:** Next.js configured for Vercel using `NEXT_PUBLIC_API_URL` and Clerk env vars

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for required Render `CORS_ORIGIN`, migration steps, and verification checks.

---

## Known Limitations & Future Improvements

- **Known Limitations:**
  - Live appointment time-slot scheduling is **not** implemented in the backend API (live mode issues walk-in tokens; time-slot UI appears only in local mock mode when `NEXT_PUBLIC_API_URL` is unset).
  - Real-time updates use HTTP polling (`7s` on token tracking, `8s` on public queue) rather than WebSockets/SSE.
  - Rate limiting uses bounded in-memory fixed windows (`Map`), suitable for a single backend instance.
  - No `GET /api/services?includeInactive=true` or `GET /api/counters?includeInactive=true` endpoint exists yet to list paused resources in the dashboard.
  - Staff dashboard reads (`overview`, `counters`, `recent-tokens`, `history`) are organization-scoped rather than restricted per individual counter assignment.
  - Database integration suites (`backend/tests/*.test.ts` beyond the zero-DB unit suites) require a dedicated non-production PostgreSQL database and were not executed against production Neon.
- **Future Improvements:**
  - Scheduled appointment slot booking (`Appointment` / `TimeSlot` models).
  - Server-Sent Events or WebSockets for instant reception board updates.
  - Redis-backed rate limiting for horizontal multi-instance scaling.
  - Dedicated local/CI test database container setup for full automated DB integration runs.

---

## Contributors & Acknowledgements

Developed for **HACKINNOVATE 2026** by the QueueFlow project team (backend and frontend contributors as recorded in the repository commit history). Built with Next.js, Express, Prisma ORM, Neon PostgreSQL, and Clerk.
