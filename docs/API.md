# QueueFlow REST API Documentation

All backend endpoints are mounted under `/api` ([backend/src/routes/index.ts](../backend/src/routes/index.ts)).

- **Total Implemented Endpoints:** 35
- **Deployed Base URL:** `https://hackinnovate-2026.onrender.com`
- **Local Default Base URL:** `http://localhost:5000`

---

## Global Conventions

### Envelopes & Status Codes
- **Standard Success Response (`200` / `201`):**
  ```json
  {
    "success": true,
    "data": {}
  }
  ```
  *(Exception: `GET /api/health` returns `{ "success": true, "status": "ok", "application": "QueueFlow", "database": { "status": "connected" }, "timestamp": "..." }`.)*
- **Standard Error Response (`400`, `401`, `403`, `404`, `409`, `429`, `500`, `503`):**
  ```json
  {
    "success": false,
    "message": "Human-readable error description",
    "error": {
      "code": "ERROR_CODE",
      "message": "Human-readable error description",
      "details": {}
    }
  }
  ```
- **Common HTTP Status Codes:** `200 OK`, `201 Created`, `400 Bad Request` (Zod validation / inactive resource / mismatch), `401 Unauthorized` (missing/invalid Clerk session or unverified cancel), `403 Forbidden` (`STAFF_NOT_REGISTERED`, `STAFF_INACTIVE`, `ORGANIZATION_INACTIVE`, `FORBIDDEN`, `COUNTER_ACCESS_DENIED`, `ORGANIZATION_ACCESS_DENIED`, `TOKEN_OWNERSHIP_VERIFICATION_FAILED`, `CORS_NOT_ALLOWED`), `404 Not Found`, `409 Conflict` (duplicate slug/email/counterNumber, invalid status transition, `TOKEN_ALREADY_CALLED`), `429 Too Many Requests` (`RATE_LIMIT_EXCEEDED`), `500 Internal Server Error`, `503 Service Unavailable` (`DATABASE_NOT_CONFIGURED`, `AUTH_NOT_CONFIGURED`).

### Authentication Header
Protected endpoints require a Clerk session JWT in the `Authorization` header:
```http
Authorization: Bearer <clerk_session_token>
```

### Timezone & Date Handling
- Queue dates (`queueDate`) use `Asia/Kolkata` (IST, UTC+05:30) formatted as `YYYY-MM-DD`.
- Dashboard date range filters (`from`, `to`) convert IST calendar boundaries to exact UTC ranges (`YYYY-MM-DDT00:00:00.000+05:30`).

### Rate Limiting
Implemented via in-memory IP window middleware ([rateLimit.ts](../backend/src/middleware/rateLimit.ts)), returning `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers:
- `POST /api/tokens`: `25` requests / `10 minutes` per IP
- `POST /api/tokens/:id/cancel`: `15` requests / `10 minutes` per IP
- `POST /api/organizations/register`: `15` requests / `15 minutes` per IP + Clerk user ID
- Public read routes (`GET /api/tokens/:id`, `GET /api/queue/:counterId`, `GET /api/services*`, `GET /api/counters*`): `180` requests / `1 minute` per IP

---

## 1. Health

### `GET /api/health`
Checks Express availability and PostgreSQL connectivity (`SELECT 1` with a 3-second timeout).
- **Auth / Role:** Public / None
- **Responses:**
  - `200 OK`: `{ "success": true, "status": "ok", "application": "QueueFlow", "database": { "status": "connected" }, "timestamp": "2026-12-13T10:00:00.000Z" }`
  - `503 Service Unavailable`: `{ "success": false, "status": "degraded", "application": "QueueFlow", "database": { "status": "disconnected", "error": "..." }, "timestamp": "..." }`

---

## 2. Authentication & Staff

### `GET /api/staff/me`
Returns the authenticated staff member's profile and active organization summary.
- **Auth / Role:** Clerk + Registered Active `STAFF` or `ADMIN`
- **Tenant Context:** Derived from `req.staff.organizationId`
- **Success (`200`):**
  ```json
  {
    "success": true,
    "data": {
      "id": "uuid",
      "organizationId": "uuid",
      "clerkUserId": "user_xxx",
      "name": "Dr. Meera Rao",
      "email": "meera@clinic.org",
      "role": "ADMIN",
      "isActive": true,
      "organization": {
        "id": "uuid",
        "name": "CityCare Clinic",
        "slug": "citycare-clinic",
        "businessType": "CLINIC",
        "isActive": true
      }
    }
  }
  ```
- **Errors:** `401 UNAUTHORIZED`, `403 STAFF_NOT_REGISTERED | STAFF_INACTIVE | ORGANIZATION_INACTIVE`, `503 AUTH_NOT_CONFIGURED`

### `GET /api/staff`
Lists all staff accounts belonging to the admin's organization ordered by `createdAt asc`.
- **Auth / Role:** Clerk + `ADMIN`
- **Tenant Context:** Scoped to `req.staff.organizationId`
- **Errors:** `401`, `403 FORBIDDEN`

### `POST /api/staff`
Creates a staff/admin record in the admin's organization. Supports optional pre-registration without `clerkUserId` (auto-claimed on first verified Clerk login matching `email`).
- **Auth / Role:** Clerk + `ADMIN`
- **Request Body:**
  ```json
  {
    "name": "Raghav Sharma",
    "email": "raghav@clinic.org",
    "role": "STAFF",
    "clerkUserId": "user_optional",
    "isActive": true
  }
  ```
- **Validation:** `name` (1–120), `email` (valid email, max 200), `role` (`"ADMIN" | "STAFF"`), optional nullable `clerkUserId` (1–200), optional `isActive` (boolean).
- **Success (`201`):** Created staff DTO.
- **Errors:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 STAFF_ALREADY_EXISTS | STAFF_EMAIL_CONFLICT`

### `PATCH /api/staff/:id`
Updates a staff member's name, email, role, or active status within the admin's organization. Admins cannot demote or deactivate themselves.
- **Auth / Role:** Clerk + `ADMIN`
- **Path Params:** `id` (UUID)
- **Request Body:** At least one of `{ name, email, role, isActive }`.
- **Errors:** `400 VALIDATION_ERROR | SELF_MODIFICATION_FORBIDDEN`, `403 ORGANIZATION_ACCESS_DENIED | FORBIDDEN`, `404 STAFF_NOT_FOUND`, `409 STAFF_EMAIL_CONFLICT`

---

## 3. Organization Management & Onboarding

### `GET /api/organizations`
Lists active organizations for public selection.
- **Auth / Role:** Public / None
- **Query Params:** Optional `businessType` (`HOSPITAL | CLINIC | SALON | PARLOUR | BANK | GOVERNMENT | OTHER`), `search` (max 120 chars, matches `name`, `slug`, or `address` case-insensitively).
- **Success (`200`):** Array of public organization summaries with `_count: { services, counters }` for active services/counters.

### `GET /api/organizations/:id`
Retrieves a single active organization by UUID or `slug`.
- **Auth / Role:** Public / None
- **Path Params:** `id` (UUID or organization slug, 1–120 chars)
- **Errors:** `400 VALIDATION_ERROR`, `404 ORGANIZATION_NOT_FOUND`

### `GET /api/organizations/:id/services`
Lists active services for the specified organization (by UUID or `slug`).
- **Auth / Role:** Public / None
- **Path Params:** `id` (UUID or slug)
- **Errors:** `404 ORGANIZATION_NOT_FOUND`

### `GET /api/organizations/:id/counters`
Lists active counters for the specified organization (by UUID or `slug`).
- **Auth / Role:** Public / None
- **Path Params:** `id` (UUID or slug)
- **Errors:** `404 ORGANIZATION_NOT_FOUND`

### `POST /api/organizations/register`
Self-service organization onboarding. Atomically creates a new `Organization` and binds the authenticated Clerk user as its `ADMIN` `Staff` record. Rejects users already belonging to an organization.
- **Auth / Role:** Clerk authenticated user (`requireAuthenticated`) — rate-limited (`15` / `15 min`)
- **Request Body:**
  ```json
  {
    "name": "CityCare Clinic",
    "slug": "citycare-clinic",
    "businessType": "CLINIC",
    "ownerName": "Dr. Meera Rao",
    "businessEmail": "admin@citycare.org",
    "contactPhone": "+919876543210",
    "address": "MG Road, Bengaluru"
  }
  ```
- **Validation:** `name` (2–120), optional `slug` (2–80, `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`; auto-slugified if omitted), `businessType` enum, `ownerName` (2–120), `businessEmail` (email, max 200), `contactPhone` (`parseIndianMobile`: 10-digit Indian mobile starting `6–9` with optional `+91`), optional nullable `address` (max 300).
- **Success (`201`):** `{ "success": true, "data": { "organization": { ... }, "staff": { ... } } }`
- **Errors:** `400 VALIDATION_ERROR | INVALID_SLUG`, `401 UNAUTHORIZED`, `409 USER_ALREADY_REGISTERED | ORG_SLUG_CONFLICT | ORG_EMAIL_CONFLICT | ORGANIZATION_CONFLICT`, `429 RATE_LIMIT_EXCEEDED`

### `GET /api/organizations/me`
Returns the full admin organization profile (`ownerName`, `businessEmail`, `contactPhone`, etc.) for the signed-in staff member's organization.
- **Auth / Role:** Clerk + `STAFF` or `ADMIN`
- **Errors:** `401`, `403`, `404 ORGANIZATION_NOT_FOUND`

### `PATCH /api/organizations/me`
Updates the admin's organization profile.
- **Auth / Role:** Clerk + `ADMIN`
- **Request Body:** At least one of `{ name, businessType, ownerName, businessEmail, contactPhone, address }`.
- **Errors:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 ORG_EMAIL_CONFLICT`

---

## 4. Services

### `GET /api/services`
Lists active services across active organizations (optionally filtered by `?organizationId=<uuid>` or `?orgSlug=<slug>`). Rate-limited (`180` / `1 min`).
- **Auth / Role:** Public / None
- **Errors:** `400 VALIDATION_ERROR`, `404 ORGANIZATION_NOT_FOUND`

### `GET /api/services/:id`
Retrieves a service by UUID (supports optional `organizationId` / `orgSlug` filter). Rate-limited (`180` / `1 min`).
- **Auth / Role:** Public / None
- **Errors:** `400 VALIDATION_ERROR`, `404 SERVICE_NOT_FOUND | ORGANIZATION_NOT_FOUND`

### `GET /api/services/:serviceId/counters`
Lists active counters belonging to a service (rate-limited `180` / `1 min`).
- **Auth / Role:** Public / None
- **Path Params:** `serviceId` (UUID)
- **Query Params:** Optional `organizationId`, `orgSlug`
- **Errors:** `400 VALIDATION_ERROR`, `404 SERVICE_NOT_FOUND | ORGANIZATION_NOT_FOUND`

### `POST /api/services`
Creates a service under `req.staff.organizationId`.
- **Auth / Role:** Clerk + `ADMIN`
- **Request Body:** `{ "name": "General OPD", "description": "Primary consultations", "estimatedServiceMinutes": 10 }`
- **Validation:** `name` (1–120), optional nullable `description` (max 500), positive integer `estimatedServiceMinutes`.
- **Success (`201`):** Service DTO.

### `PATCH /api/services/:id`
Updates service fields within the admin's organization.
- **Auth / Role:** Clerk + `ADMIN`
- **Path Params:** `id` (UUID)
- **Errors:** `400 VALIDATION_ERROR`, `403 ORGANIZATION_ACCESS_DENIED`, `404 SERVICE_NOT_FOUND`

### `PATCH /api/services/:id/status`
Activates or deactivates a service (`{ "isActive": boolean }`). Prevents deactivating a service with active counters (`409 SERVICE_HAS_ACTIVE_COUNTERS`).
- **Auth / Role:** Clerk + `ADMIN`
- **Errors:** `400`, `403`, `404`, `409 SERVICE_HAS_ACTIVE_COUNTERS`

---

## 5. Counters

### `GET /api/counters`
Lists active counters with service and assigned staff names (`id, name` only; rate-limited `180` / `1 min`).
- **Auth / Role:** Public / None
- **Query Params:** Optional `organizationId`, `orgSlug`

### `GET /api/counters/:id`
Retrieves a counter by UUID (`180` / `1 min` rate limit).
- **Auth / Role:** Public / None
- **Errors:** `400`, `404 COUNTER_NOT_FOUND`

### `POST /api/counters`
Creates a counter in the admin's organization. Counter numbers are unique per organization.
- **Auth / Role:** Clerk + `ADMIN`
- **Request Body:**
  ```json
  {
    "name": "OPD Desk 1",
    "counterNumber": 1,
    "serviceId": "uuid",
    "assignedStaffId": "uuid",
    "averageServiceMinutes": 10
  }
  ```
- **Validation:** `name` (1–120), positive int `counterNumber`, `serviceId` (UUID), optional nullable `assignedStaffId` (UUID), optional positive int `averageServiceMinutes` (defaults to service `estimatedServiceMinutes`).
- **Success (`201`):** Admin Counter DTO.
- **Errors:** `400 SERVICE_INACTIVE | STAFF_INACTIVE`, `403 ORGANIZATION_ACCESS_DENIED`, `404 SERVICE_NOT_FOUND | STAFF_NOT_FOUND`, `409 COUNTER_NUMBER_CONFLICT`

### `PATCH /api/counters/:id`
Updates counter properties. Rejects changing `serviceId` if tokens already reference the counter (`409 COUNTER_HAS_TOKENS`).
- **Auth / Role:** Clerk + `ADMIN`

### `PATCH /api/counters/:id/status`
Activates or pauses a counter (`{ "isActive": boolean }`).
- **Auth / Role:** Clerk + `ADMIN`

### `PATCH /api/counters/:id/assign-staff`
Assigns or unassigns an active staff member (`{ "assignedStaffId": "uuid" | null }`).
- **Auth / Role:** Clerk + `ADMIN`

---

## 6. Token Generation, Tracking, Cancellation & History

### `POST /api/tokens`
Generates a sequential daily digital token for a customer and logs an initial `WAITING` `TokenEvent`. Rate-limited (`25` requests / `10 min` per IP).
- **Auth / Role:** Public / None
- **Request Body:**
  ```json
  {
    "organizationId": "optional-uuid",
    "customerName": "Ananya Verma",
    "customerPhone": "9876543210",
    "serviceId": "uuid",
    "counterId": "uuid"
  }
  ```
- **Validation:** `customerName` (1–120), `customerPhone` (`parseIndianMobile`: 10-digit Indian mobile `/^(?:\+91)?[6-9]\d{9}$/`), `serviceId` & `counterId` (UUIDs). Rejects inactive organization/service/counter or cross-service/org mismatch (`400`).
- **Success (`201`):** Public Token DTO (`customerPhone` omitted).
- **Errors:** `400 VALIDATION_ERROR | ORGANIZATION_INACTIVE | SERVICE_INACTIVE | COUNTER_INACTIVE | SERVICE_ORGANIZATION_MISMATCH | COUNTER_ORGANIZATION_MISMATCH | COUNTER_SERVICE_MISMATCH`, `404 SERVICE_NOT_FOUND | COUNTER_NOT_FOUND`, `429 RATE_LIMIT_EXCEEDED`

### `GET /api/tokens/:id`
Fetches live public tracking data for a token UUID, including dynamic `queuePosition` and `estimatedWaitMinutes` (both `null` for terminal statuses `COMPLETED`, `SKIPPED`, `CANCELLED`; `0` for `CALLED`). Rate-limited (`180` / `1 min`). **Never returns `customerPhone`.**
- **Auth / Role:** Public / None
- **Path Params:** `id` (UUID)
- **Query Params:** Optional `organizationId`, `orgSlug`
- **Success (`200`):**
  ```json
  {
    "success": true,
    "data": {
      "id": "uuid",
      "organizationId": "uuid",
      "tokenNumber": 3,
      "displayToken": "C1-003",
      "customerName": "Ananya Verma",
      "status": "WAITING",
      "queueDate": "2026-12-13",
      "calledAt": null,
      "completedAt": null,
      "createdAt": "2026-12-13T09:10:00.000Z",
      "organization": { "id": "uuid", "name": "CityCare Clinic", "slug": "citycare-clinic", "businessType": "CLINIC" },
      "service": { "id": "uuid", "name": "General OPD", "estimatedServiceMinutes": 10 },
      "counter": { "id": "uuid", "name": "Counter 1", "counterNumber": 1, "averageServiceMinutes": 10 },
      "queuePosition": 2,
      "estimatedWaitMinutes": 10
    }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `404 TOKEN_NOT_FOUND | ORGANIZATION_NOT_FOUND`

### `POST /api/tokens/:id/cancel`
Cancels an eligible token, logs a `CANCELLED` `TokenEvent`, and returns the updated token + recalculated `updatedQueue` snapshot. Rate-limited (`15` / `10 min` per IP).
- **Auth / Role:**
  - **Customer path:** Provide `{ "customerPhone": "9876543210" }` (`parseIndianMobile`: `/^(?:\+91)?[6-9]\d{9}$/`) matching the booking phone (constant-time normalized 10-digit check). Allowed for `WAITING` tokens only (`CALLED` returns `409 TOKEN_ALREADY_CALLED`).
  - **Staff/Admin path:** Clerk Bearer token (`requireStaff`) + counter authorization (`ADMIN` or assigned `STAFF`, active counter). Allowed for `WAITING` or `CALLED` tokens.
- **Path Params:** `id` (UUID)
- **Request Body:** `{ "customerPhone": "..." }` (for customers) or `{}` (for authenticated staff).
- **Success (`200`):** Updated Token DTO with `status: "CANCELLED"`, `queuePosition: null`, `estimatedWaitMinutes: null`, and `updatedQueue` (`{ queueDate, counterId, calledToken, totalWaiting, waitingTokens }`).
- **Errors:** `400 VALIDATION_ERROR | COUNTER_INACTIVE`, `401 CUSTOMER_VERIFICATION_REQUIRED | UNAUTHORIZED`, `403 TOKEN_OWNERSHIP_VERIFICATION_FAILED | COUNTER_ACCESS_DENIED | ORGANIZATION_ACCESS_DENIED`, `404 TOKEN_NOT_FOUND | COUNTER_NOT_FOUND`, `409 TOKEN_ALREADY_CALLED | INVALID_STATUS_TRANSITION | CONCURRENT_MODIFICATION`, `429 RATE_LIMIT_EXCEEDED`

### `GET /api/tokens/:id/history`
Returns the chronological `TokenEvent` audit trail for a token within the staff member's organization (`customerPhone` excluded).
- **Auth / Role:** Clerk + `STAFF` or `ADMIN`
- **Errors:** `401`, `403 ORGANIZATION_ACCESS_DENIED`, `404 TOKEN_NOT_FOUND`

---

## 7. Queue Management & Operations

### `GET /api/queue/:counterId`
Returns the public live queue for a counter on today's IST date (`calledToken`, `totalWaiting`, and FIFO `waitingTokens` enriched with `queuePosition` and `estimatedWaitMinutes`). Excludes `customerPhone`. Rate-limited (`180` / `1 min`).
- **Auth / Role:** Public / None
- **Path Params:** `counterId` (UUID)
- **Query Params:** Optional `organizationId`, `orgSlug`
- **Errors:** `400`, `404 COUNTER_NOT_FOUND | ORGANIZATION_NOT_FOUND`

### `POST /api/counters/:counterId/call-next`
Atomically promotes the oldest `WAITING` token (`createdAt ASC, tokenNumber ASC`) for today's IST date to `CALLED` using `SELECT ... FOR UPDATE` counter row locking and partial unique index enforcement. Rejects if another token is already `CALLED`.
- **Auth / Role:** Clerk + `ADMIN` or assigned `STAFF` (counter must be active)
- **Path Params:** `counterId` (UUID)
- **Errors:** `400 COUNTER_INACTIVE`, `403 COUNTER_ACCESS_DENIED | ORGANIZATION_ACCESS_DENIED`, `404 COUNTER_NOT_FOUND | QUEUE_EMPTY`, `409 TOKEN_ALREADY_CALLED | CONCURRENT_MODIFICATION`

### `POST /api/tokens/:id/complete`
Transitions a `CALLED` token to `COMPLETED`, sets `completedAt`, and logs a `TokenEvent`. Does not auto-call the next waiting token.
- **Auth / Role:** Clerk + `ADMIN` or assigned `STAFF`
- **Path Params:** `id` (UUID)
- **Errors:** `400 COUNTER_INACTIVE`, `403 COUNTER_ACCESS_DENIED | ORGANIZATION_ACCESS_DENIED`, `404 TOKEN_NOT_FOUND | COUNTER_NOT_FOUND`, `409 INVALID_STATUS_TRANSITION`

### `POST /api/tokens/:id/skip`
Transitions either a **`WAITING`** or **`CALLED`** token to `SKIPPED`, logs a `TokenEvent` with its `previousStatus`, clears active serving or waiting membership, and returns the token plus recalculated `updatedQueue`. Does not auto-call the next token.
- **Auth / Role:** Clerk + `ADMIN` or assigned `STAFF`
- **Path Params:** `id` (UUID)
- **Errors:** `400 COUNTER_INACTIVE`, `403 COUNTER_ACCESS_DENIED | ORGANIZATION_ACCESS_DENIED`, `404 TOKEN_NOT_FOUND | COUNTER_NOT_FOUND`, `409 INVALID_STATUS_TRANSITION`

---

## 8. Dashboard

All dashboard routes require `requireStaff` and are strictly scoped to `req.staff.organizationId`.

### `GET /api/dashboard/overview`
Aggregates token counts across statuses (`totalTokens`, `waitingTokens`, `servingTokens`, `completedTokens`, `skippedTokens`, `cancelledTokens`) within the IST date range plus active `services`/`counters`/`staff` totals.
- **Auth / Role:** Clerk + `STAFF` or `ADMIN`
- **Query Params:** Optional `from` (`YYYY-MM-DD`), `to` (`YYYY-MM-DD`) — defaults to today in `Asia/Kolkata`. Rejects `from > to`.

### `GET /api/dashboard/counters`
Returns per-active-counter token counts (`waitingTokens`, `completedTokens`, `skippedTokens`, `cancelledTokens`), assigned staff name, `averageServiceMinutes`, and today's `currentCalledToken`.
- **Auth / Role:** Clerk + `STAFF` or `ADMIN`
- **Query Params:** Optional `from`, `to` (`YYYY-MM-DD`)

### `GET /api/dashboard/recent-tokens`
Returns paginated tokens for the staff member's organization ordered by `createdAt desc, tokenNumber desc` (`customerPhone` excluded).
- **Auth / Role:** Clerk + `STAFF` or `ADMIN`
- **Query Params:** `page` (int ≥ 1, default `1`), `limit` (int 1–50, default `10`), optional `status` (`WAITING | CALLED | COMPLETED | SKIPPED | CANCELLED`), optional `counterId` (UUID), optional `serviceId` (UUID).
- **Success (`200`):** `{ "success": true, "data": { "items": [...], "pagination": { "page": 1, "limit": 10, "totalItems": 0, "totalPages": 0 } } }`
