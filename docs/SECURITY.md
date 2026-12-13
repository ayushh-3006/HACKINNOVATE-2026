# QueueFlow Security & Authorization Architecture

QueueFlow applies defense-in-depth across frontend routing, API authentication, tenant isolation, rate limiting, validation, and data privacy.

---

## 1. Authentication & Session Verification (Clerk)

- **Frontend ([layout.tsx](../frontend/src/app/layout.tsx), [proxy.ts](../frontend/src/proxy.ts)):**
  - Single `<ClerkProvider>` wraps the application using `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`.
  - Next.js middleware (`proxy.ts`) protects `/dashboard` and `/dashboard/*` via `clerkMiddleware` + `auth.protect()`.
  - **Fail-Closed Proxy & Client Guard:** If `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` or `CLERK_SECRET_KEY` is missing, `proxy.ts` rejects `/dashboard` requests with **HTTP `503`** (`Cache-Control: no-store`), and [StaffDashboardClient.tsx](../frontend/src/components/dashboard/StaffDashboardClient.tsx) renders a locked error notice instead of granting fallback access. Public customer pages (`/`, `/book`, `/queue`, `/track`) remain unaffected.
- **Backend ([auth.ts](../backend/src/middleware/auth.ts)):**
  - Every request passes through `attachClerkAuth` (`clerkMiddleware`).
  - Frontend route protection **never replaces backend authorization**: protected APIs explicitly invoke `requireAuthenticated`, `requireStaff`, `requireRoles("ADMIN")`, or `attachOptionalStaffForCancel`.
  - `requireStaff` fails closed (`503` if Clerk config missing, `401` if unauthenticated, `403` if the Clerk user has no active `Staff` record or belongs to an inactive organization).

---

## 2. Role-Based Access Control (RBAC) & Tenant Isolation

- **Database-Backed Identity & Roles:** Roles (`ADMIN`, `STAFF`) and tenant membership (`organizationId`) are read exclusively from PostgreSQL `Staff` rows keyed by verified Clerk `userId`. Client-supplied `role`, `staffId`, or `organizationId` values on staff/admin mutations are never trusted.
- **Self-Signup Privilege Prevention:** Public Clerk sign-up (`/sign-up`) only creates a Clerk identity; it never assigns `STAFF` or `ADMIN` access. Staff accounts require either:
  1. Atomic organization onboarding (`/register-organization` → `POST /api/organizations/register`), binding the creator as `ADMIN` only if they have no existing `Staff` membership, or
  2. Explicit creation by an organization `ADMIN` (`POST /api/staff`), or
  3. CLI provisioning ([provision-admin.ts](../backend/src/scripts/provision-admin.ts)).
- **Multi-Tenant Isolation:** Every service (`service.service.ts`, `counter.service.ts`, `staff.service.ts`, `queue.service.ts`, `dashboard.service.ts`, `token.service.ts`) verifies `resource.organizationId === actor.organizationId` (`403 ORGANIZATION_ACCESS_DENIED`).
- **Counter Authorization (IDOR Guard):** `callNextToken`, `completeToken`, `skipToken`, and staff `cancelToken` call `assertCounterAuthorization`: `STAFF` users can only operate counters where `counter.assignedStaffId === actor.id`; `ADMIN` users can operate any active counter within their own organization.

---

## 3. Public vs Protected Endpoints & Ownership Verification

| Access Tier | Endpoints | Protection Mechanism |
|---|---|---|
| **Public Read** | `/api/health`, `GET /api/organizations*`, `GET /api/services*`, `GET /api/counters*`, `GET /api/queue/:counterId`, `GET /api/tokens/:id` | Rate limiting (`180` / `1 min`), UUID/Zod query validation, strict active-org filtering, zero `customerPhone` exposure |
| **Public Write** | `POST /api/tokens` | Rate limiting (`25` / `10 min` per IP), strict Zod & Indian phone validation, active service/counter/org validation |
| **Shared Customer/Staff** | `POST /api/tokens/:id/cancel` | Rate limiting (`15` / `10 min`), customer 10-digit normalized phone match via `crypto.timingSafeEqual` (`WAITING` only) OR verified Clerk `requireStaff` + counter check |
| **Authenticated User** | `POST /api/organizations/register` | Valid Clerk session (`requireAuthenticated`), rate limiting (`15` / `15 min`), single-membership check |
| **Staff & Admin** | `/api/staff/me`, `/api/organizations/me`, `/api/dashboard/*`, `/api/tokens/:id/history`, queue actions | `requireStaff` + `organizationId` scoping |
| **Admin Only** | `POST/PATCH /api/services*`, `POST/PATCH /api/counters*`, `GET/POST/PATCH /api/staff*`, `PATCH /api/organizations/me` | `requireStaff` + `requireAdmin` + `organizationId` scoping |

---

## 4. Transport, Headers, CORS, Rate Limiting & Validation

- **Helmet:** `helmet()` sets secure HTTP response headers in [app.ts](../backend/src/app.ts).
- **Proxy Trust:** `app.set("trust proxy", 1)` ensures `req.ip` reflects client IPs behind Render/reverse proxies.
- **CORS Hardening ([env.ts](../backend/src/config/env.ts), [app.ts](../backend/src/app.ts)):**
  - `parseCorsOrigins` strips trailing slashes, validates `http:`/`https:` URLs, ignores malformed entries, and explicitly rejects wildcard `"*"` origins because `credentials: true` is enabled.
  - Non-allowed browser origins fail with `403 CORS_NOT_ALLOWED`.
- **Bounded Rate Limiting ([rateLimit.ts](../backend/src/middleware/rateLimit.ts)):** Fixed-window per-IP counters capped at `10,000` entries with `.unref()` periodic cleanup prevent unbounded memory growth while returning `429 RATE_LIMIT_EXCEEDED` and `Retry-After` headers.
- **Request Validation:** Every request `params`, `query`, and `body` passes through Zod schemas (`validateRequest`) before reaching controllers. Body size is limited to `1mb` (`express.json({ limit: "1mb" })`).
- **Safe Error Handling:** [errorHandler.ts](../backend/src/middleware/errorHandler.ts) suppresses raw stack traces and internal database errors in `NODE_ENV=production`.

---

## 5. Sensitive Data & Database Safety

- **Phone Number Privacy:** `Token.customerPhone` is never selected in `PUBLIC_TOKEN_SELECT`, `QUEUE_TOKEN_SELECT`, `getRecentTokens`, or `getTokenHistory`, and is masked (`••••••XXXX`) on the `/book` Step 4 confirmation screen ([BookTokenClient.tsx](../frontend/src/components/customer/BookTokenClient.tsx)).
- **Environment Isolation:** `CLERK_SECRET_KEY`, `DATABASE_URL`, and `DIRECT_URL` remain server-only; `.env` and `.env.local` are gitignored and never embedded into client bundles (verified in `.next/static/chunks/*.js`).
- **SQL & Concurrency Safety:** Prisma parameterized queries and typed `$queryRaw` tagged templates prevent SQL injection, while `FOR UPDATE` row locks + PostgreSQL unique constraints protect sequence numbers and serving exclusivity.
