# QueueFlow Deployment Guide

This document describes QueueFlow's production deployment topology across **Render** (Backend API), **Vercel** (Frontend), **Neon** (PostgreSQL), and **Clerk** (Authentication), separating verified details from required manual deployment steps.

---

## 1. Verified Production Components

- **Backend API URL (Render):** `https://hackinnovate-2026.onrender.com`
- **Health Endpoint:** `GET https://hackinnovate-2026.onrender.com/api/health`
  - Confirmed `HTTP 200` returning `{ "success": true, "status": "ok", "application": "QueueFlow", "database": { "status": "connected" } }`.
- **Database Provider:** Neon PostgreSQL connected over SSL (`DATABASE_URL` + `DIRECT_URL`).
- **Frontend Build Verified:** `next build` (`Next.js 16.5.1` Turbopack) builds all 14 routes + `ƒ Proxy` middleware with `NEXT_PUBLIC_API_URL=https://hackinnovate-2026.onrender.com`.

---

## 2. Backend Deployment (Render Web Service)

- **Root Directory:** `backend`
- **Build Command:**
  ```bash
  npm ci && npm run prisma:generate && npm run build
  ```
- **Start Command:**
  ```bash
  npm run start
  ```
  *(Executes `node dist/server.js` using [package.json](../backend/package.json).)*
- **Health Check Path:** `/api/health`
- **Required Render Environment Variables:**
  - `NODE_ENV=production`
  - `PORT` (provided by Render, defaults to `5000` locally)
  - `DATABASE_URL` (Neon pooled URL with `?sslmode=require`)
  - `DIRECT_URL` (Neon direct connection URL for Prisma migrations)
  - `CLERK_PUBLISHABLE_KEY`
  - `CLERK_SECRET_KEY`
  - `CORS_ORIGIN` — **Must explicitly list your exact Vercel frontend origin** (comma-separated if multiple, no trailing slashes, never `*`), e.g.:
    ```text
    CORS_ORIGIN=https://your-queueflow-app.vercel.app
    ```
- **Cold-Start Behavior:** On Render free-tier instances, the first request after idle periods may experience a cold-start delay while the Node process wakes and opens the Neon pool (`connectionTimeoutMillis: 10000`).

---

## 3. Database Migration Deployment (Neon)

Whenever new Prisma migrations are merged (including `20261213084200_add_multi_tenant_organizations` and `20261213100000_add_cancelled_token_status`), apply them safely against Neon before serving new endpoints:

```bash
cd backend
npx prisma migrate deploy
```

- `prisma.config.ts` automatically prefers `DIRECT_URL` over `DATABASE_URL` for migration locks.
- Never run `prisma migrate reset` or `prisma db push --force-reset` against production Neon.

---

## 4. Frontend Deployment (Vercel)

- **Root Directory:** `frontend`
- **Framework Preset:** Next.js (`16.5.1`)
- **Build Command:** `npm run build` (`next build`)
- **Required Vercel Environment Variables:**
  - `NEXT_PUBLIC_API_URL=https://hackinnovate-2026.onrender.com`
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
  - `CLERK_SECRET_KEY` *(required by `frontend/src/proxy.ts` middleware so `/dashboard` does not fail closed with `503`)*
- *(Optional standard Clerk routes: `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up`)*

---

## 5. Clerk Production Configuration

1. Ensure the **same Clerk application** keys (`CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY`) are used across Vercel and Render so frontend Bearer JWTs verify cleanly on the backend.
2. Add your deployed Vercel domain (`https://<your-vercel-domain>`) to Clerk's allowed origins / redirect URLs in the Clerk Dashboard.

---

## 6. Post-Deployment Verification Checklist (Manual Steps)

1. **Backend Health:** `curl https://hackinnovate-2026.onrender.com/api/health` → confirm `200 OK` and `database.status === "connected"`.
2. **Database Schema Sync:** Confirm `npx prisma migrate deploy` has applied all 5 migrations (including `CANCELLED` enum value and `Organization` table) on Neon.
3. **CORS Check:** Confirm browser requests from your Vercel URL succeed without `CORS_NOT_ALLOWED` errors.
4. **Organization Onboarding & Demo Smoke Test:**
   - Sign in on your deployed frontend and create an organization at `/register-organization`.
   - Add Services, Counters, and Staff inside `/dashboard` (`Organization Setup`).
   - Book a token on `/book`, verify live position/ETA on `/track/<uuid>` and `/queue`, test **Call Next** / **Skip** / **Cancel** / **Complete**, and verify `401`/`403` isolation.
