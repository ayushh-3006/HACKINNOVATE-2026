# Contributing to QueueFlow

Thank you for contributing to QueueFlow. Please follow these workflow, architecture, security, and validation guidelines so changes stay clean, type-safe, and safe for shared deployments.

---

## 1. Local Project Setup

1. Clone the repository and review [docs/SETUP.md](docs/SETUP.md).
2. Copy `backend/.env.example` → `backend/.env` and `frontend/.env.example` → `frontend/.env.local`.
3. Install dependencies with `npm ci` inside both `backend/` and `frontend/`.
4. Generate the Prisma Client (`npm run prisma:generate` inside `backend/`) before running typechecks or starting the backend server.

---

## 2. Branching & Git Workflow

- `main`: Stable baseline branch.
- `dev`: Shared integration branch targeted by pull requests.
- Feature / developer branches (e.g., `feature/<short-topic>` or developer-scoped branches): create from the latest `dev` and keep frontend and backend scopes clean.
- Always run `git status` and inspect `git diff` before staging commits.
- Never force-push shared branches (`main` or `dev`), and never commit `.env`, `.env.local`, or secret keys.

---

## 3. Code Organization Conventions

### Backend (`backend/src/`)
Follow the existing modular monolith boundaries:
- `routes/` — Express route definitions, middleware attachment (`requireStaff`, `requireAdmin`, `createRateLimiter`, `validateRequest`).
- `controllers/` — HTTP request parsing (`req.params`, `res.locals.validatedQuery`, `req.body`, `req.staff`) and JSON responses.
- `services/` — Business rules, Prisma queries, `prisma.$transaction` boundaries, row locking (`FOR UPDATE`), and `AppError` throws.
- `validators/` — Zod schemas and exported inferred TypeScript types.
- `middleware/` — Auth (`auth.ts`), rate limiting (`rateLimit.ts`), Zod validation (`validate.ts`), error/404 handlers.

### Frontend (`frontend/src/`)
- `app/` — Next.js App Router pages and metadata.
- `components/` — Modular client/layout/UI components grouped by domain (`auth/`, `customer/`, `dashboard/`, `landing/`, `layout/`, `ui/`).
- `lib/` — API client (`api.ts`), backend DTOs (`backend-types.ts`), and domain services (`booking-service.ts`, `live-queue-service.ts`, `staff-queue-service.ts`, `organization-service.ts`).

---

## 4. API & Validation Rules

- Validate all request `params`, `query`, and `body` payloads with Zod via `validateRequest(...)`.
- Return standard envelopes:
  - Success: `{ "success": true, "data": ... }`
  - Errors: throw `AppError(message, statusCode, code, details)` so [errorHandler.ts](backend/src/middleware/errorHandler.ts) emits `{ "success": false, "message": "...", "error": { "code": "...", "message": "..." } }`.
- Keep all frontend API calls aligned with implemented routes in [docs/API.md](docs/API.md). Do not invent endpoints or response fields.
- Keep `backend/dist/` in sync (`npm run build` inside `backend/`) if compiled output is tracked in your branch.

---

## 5. Database & Prisma Migration Precautions

- Preserve Prisma ORM v7 configuration (`backend/prisma.config.ts` and `@prisma/adapter-pg` in `backend/src/config/database.ts`). Do not downgrade to Prisma 6 syntax.
- Always inspect generated SQL before running or committing migrations (`backend/prisma/migrations/`).
- Additive enum/column migrations must be backwards-safe for existing rows (see `20261213084200_add_multi_tenant_organizations/migration.sql` and `20261213100000_add_cancelled_token_status/migration.sql`).
- **Never** run destructive tests, resets, or ad-hoc writes against a shared or production Neon database. Use a separate local or staging PostgreSQL database for integration testing.

---

## 6. Security Checklist for Every Change

- Never trust client-supplied `role`, `staffId`, or `organizationId` on authenticated mutations; derive `actor` and `actor.organizationId` from `req.staff`.
- Keep `customerPhone` excluded from public token/queue/dashboard responses and masked when shown back in booking UI.
- Never weaken `frontend/src/proxy.ts` fail-closed protection or expose `CLERK_SECRET_KEY` / `DATABASE_URL` to client bundles.
- Apply `createRateLimiter` to new unauthenticated write/verification endpoints.

---

## 7. Testing & Pull Request Checklist

Before opening a PR targeting `dev`:

1. **Backend:**
   - `npx prisma validate`
   - `npm run prisma:generate`
   - `npm run typecheck`
   - `npm run build`
   - `npx tsx --test tests/security-unit.test.ts tests/cancel-skip-unit.test.ts`
   - `npm test` (only when connected to a dedicated non-production test database)
2. **Frontend:**
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npm run build`
3. **Git Hygiene:**
   - `git diff --check` exits `0`.
   - Update `docs/API.md`, `docs/DATABASE.md`, or `README.md` if endpoints, schema, or setup scripts changed.
