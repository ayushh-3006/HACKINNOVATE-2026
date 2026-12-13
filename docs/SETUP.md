# QueueFlow Local Setup & Environment Reference

Follow these steps to configure and run both the QueueFlow backend and frontend locally.

---

## 1. Prerequisites

- **Node.js & npm:** Node.js 20+ (project verified on Node `26.15.0` / npm)
- **PostgreSQL Database:** Neon PostgreSQL (or local PostgreSQL 15+ for isolated dev/testing)
- **Clerk Account:** Application providing Publishable Key and Secret Key

*(Package configuration lives in [backend/package.json](../backend/package.json) and [frontend/package.json](../frontend/package.json); `"engines"` is not pinned in either file.)*

---

## 2. Clone & Install Dependencies

```bash
git clone <your-repository-url>
cd HACKINNOVATE-2026

# Backend dependencies (preserving Prisma 7.10.1 lockfile)
cd backend
npm ci

# Frontend dependencies
cd ../frontend
npm ci
```

---

## 3. Environment Variable Reference

Every environment variable referenced in the codebase is listed below. Never commit `.env` or `.env.local`.

### Backend (`backend/.env` — template at [backend/.env.example](../backend/.env.example))

| Variable | Scope | Required | Default | Purpose & Configuration |
|---|---|---|---|---|
| `PORT` | Backend | Optional | `5000` | Express server port |
| `NODE_ENV` | Backend | Optional | `development` | `development`, `test`, or `production` |
| `CORS_ORIGIN` | Backend | Recommended | `http://localhost:3000` | Comma-separated exact allowed frontend origins (no wildcards `*` or trailing slashes) |
| `DATABASE_URL` | Backend | Required for DB | — | Pooled PostgreSQL connection string (`?sslmode=require`) used by `pg.Pool` / `@prisma/adapter-pg` |
| `DIRECT_URL` | Backend | Recommended | Falls back to `DATABASE_URL` | Direct unpooled PostgreSQL URL used by `prisma.config.ts` for migrations |
| `CLERK_PUBLISHABLE_KEY` | Backend | Required for Auth | — | Clerk publishable key (`pk_test_...` / `pk_live_...`) used by `@clerk/express` |
| `CLERK_SECRET_KEY` | Backend | Required for Auth | — | Clerk secret key (`sk_test_...` / `sk_live_...`) used by `@clerk/express` & `clerkClient` |
| `ADMIN_CLERK_USER_ID` | CLI Script | Optional | — | Alternative to `--clerk-user-id` for `npm run provision:admin` |
| `ADMIN_NAME` | CLI Script | Optional | — | Alternative to `--name` for `npm run provision:admin` |
| `ADMIN_EMAIL` | CLI Script | Optional | — | Alternative to `--email` for `npm run provision:admin` |
| `ADMIN_ORG_NAME` | CLI Script | Optional | `"CityCare Clinic"` | Alternative to `--org-name` for `npm run provision:admin` |
| `ADMIN_ORG_SLUG` | CLI Script | Optional | Slugified `ADMIN_ORG_NAME` | Alternative to `--org-slug` for `npm run provision:admin` |

### Frontend (`frontend/.env.local` — template at [frontend/.env.example](../frontend/.env.example))

| Variable | Scope | Required | Default | Purpose & Configuration |
|---|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Frontend (Client + Server) | Required for Live API | `""` (local mock mode if omitted) | Backend API base URL without `/api` suffix (e.g., `http://localhost:5000` locally or `https://hackinnovate-2026.onrender.com` in production) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Frontend (Client + Middleware) | Required for Auth | — | Clerk publishable key (`pk_test_...` / `pk_live_...`) |
| `CLERK_SECRET_KEY` | Frontend (Server Middleware) | Required for `/dashboard` | — | Clerk secret key used by `frontend/src/proxy.ts` (`auth.protect()`). `/dashboard` fails closed (`503`) if omitted. |

*(Optional standard Clerk URL variables such as `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `NEXT_PUBLIC_CLERK_SIGN_UP_URL` work with Clerk Next.js defaults `/sign-in` and `/sign-up`.)*

---

## 4. Database, Prisma & Migration Setup

```bash
cd backend
cp .env.example .env
# Edit backend/.env with your DATABASE_URL, DIRECT_URL, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY

# Validate schema, generate Prisma Client v7, and apply migrations
npx prisma validate
npm run prisma:generate
npx prisma migrate deploy
```

### Optional: CLI Admin Provisioning
Instead of CLI provisioning, owners can self-register at `/register-organization`. To seed an admin via CLI:

```bash
cd backend
npm run provision:admin -- --clerk-user-id user_xxx --name "Dr. Admin" --email "admin@clinic.org" --org-name "CityCare Clinic"
```

---

## 5. Run Frontend & Backend

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — Frontend App (http://localhost:3000)
cd frontend
cp .env.example .env.local
# Edit frontend/.env.local with NEXT_PUBLIC_API_URL=http://localhost:5000 and Clerk keys
npm run dev
```

Verify health endpoint: `curl http://localhost:5000/api/health`

---

## 6. Running Validations & Tests

```bash
# Backend checks
cd backend
npx prisma validate
npm run prisma:generate
npm run typecheck
npm run build
npx tsx --test tests/security-unit.test.ts tests/cancel-skip-unit.test.ts

# Full PostgreSQL integration suite (ONLY against a dedicated test DB, NEVER production!)
# npm test

# Frontend checks
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## 7. Common Setup Troubleshooting

- **`Cannot find module '@prisma/client'` in `backend`:** Run `npm ci` followed by `npm run prisma:generate` inside `backend/`.
- **HTTP `503` on `/dashboard`:** Verify both `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` are set in `frontend/.env.local` and restart `next dev`.
- **CORS `403 CORS_NOT_ALLOWED` error:** Check `CORS_ORIGIN` in `backend/.env` matches the exact frontend origin (e.g., `http://localhost:3000`, no trailing slash).
- **Frontend shows simulated demo data on `/book` or `/queue`:** `NEXT_PUBLIC_API_URL` is unset or empty in `frontend/.env.local`. Set it and restart the frontend server.
- **`403 STAFF_NOT_REGISTERED` after Clerk sign-in:** Complete organization setup at `/register-organization` or ask your organization's `ADMIN` to add your email/Clerk ID via `/dashboard` (`Organization Setup`).
