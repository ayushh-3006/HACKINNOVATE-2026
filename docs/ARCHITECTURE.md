# QueueFlow Architecture

QueueFlow is implemented as a cleanly separated two-tier system: a **Next.js App Router frontend** communicating over REST/JSON with an **Express modular monolith backend** backed by **Neon PostgreSQL (Prisma ORM v7)** and **Clerk Authentication**.

---

## 1. System Components

### Frontend (`frontend/`)
- **Routing (`src/app/`):**
  - Public customer routes: `/`, `/book`, `/queue`, `/track`, `/track/[tokenId]`
  - Auth & onboarding routes: `/login`, `/signup`, `/sign-in/[[...sign-in]]`, `/sign-up/[[...sign-up]]`, `/register-organization`
  - Protected staff console: `/dashboard` (guarded by `frontend/src/proxy.ts`)
- **API & Domain Services (`src/lib/`):**
  - [api.ts](../frontend/src/lib/api.ts) routes cross-origin browser requests through [api/proxy/[...path]/route.ts](../frontend/src/app/api/proxy/[...path]/route.ts), unwraps `{ success: true, data }`, attaches `Authorization: Bearer <token>`, parses `ApiError`, and surfaces friendly messages for `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `502`, `503`.
  - [booking-service.ts](../frontend/src/lib/booking-service.ts), [live-queue-service.ts](../frontend/src/lib/live-queue-service.ts), [staff-queue-service.ts](../frontend/src/lib/staff-queue-service.ts), [organization-service.ts](../frontend/src/lib/organization-service.ts).
- **Live Updates (Polling):**
  - `/track/[tokenId]` polls `GET /api/tokens/:id` + `GET /api/queue/:counterId` every `7000ms` while `status` is `WAITING` or `CALLED`, stopping automatically on `COMPLETED`, `SKIPPED`, `CANCELLED`, or component unmount (`AbortController`).
  - `/queue` uses a `useSyncExternalStore` subscription store (`useLiveQueueSnapshot`) polling `/api/counters` + `/api/queue/:counterId` every `8000ms`, pausing when the browser tab is hidden (`visibilitychange`), and clearing timers/requests on unmount.
  - `/dashboard` loads fresh snapshots on mount, filter changes, manual **Refresh**, and after queue/admin mutations.

### Backend Modular Monolith (`backend/src/`)
- **HTTP Pipeline ([app.ts](../backend/src/app.ts)):** `trust proxy = 1` → `helmet()` → strict `cors()` → `express.json({ limit: "1mb" })` → Clerk `attachClerkAuth` → `/api` routers (`createRateLimiter`, `validateRequest`, auth guards, controllers) → `notFoundHandler` → `errorHandler`.
- **Database Layer ([database.ts](../backend/src/config/database.ts)):** Prisma ORM `7.10.1` configured via `prisma.config.ts` and `@prisma/adapter-pg` + `pg.Pool`.
- **Multi-Tenant Isolation:** Every authenticated request resolves `req.staff` from Clerk `userId` and scopes all service, counter, token, queue, dashboard, and staff operations by `req.staff.organizationId`.

---

## 2. Architecture & Flow Diagrams

### 2.1 High-Level System Architecture

```mermaid
flowchart LR
  Customer["Customer Browser (/book, /queue, /track)"] --> NextApp["Next.js 16 App Router (Vercel / Local)"]
  Staff["Staff / Admin Browser (/dashboard, /register-organization)"] --> NextApp
  NextApp -->|"Clerk SDK + proxy.ts"| Clerk["Clerk Auth Service"]
  NextApp -->|"REST JSON + Bearer JWT"| ExpressAPI["Express 5 Modular Monolith (Render)"]
  ExpressAPI -->|"JWT Session Verification"| Clerk
  ExpressAPI -->|"Zod + RateLimit + RBAC Services"| Prisma["Prisma 7 + @prisma/adapter-pg"]
  Prisma -->|"Connection Pool (SSL)"| Neon["Neon PostgreSQL"]
```

### 2.2 Customer Token Booking Flow

```mermaid
sequenceDiagram
  actor Customer
  participant BookUI as "/book (BookTokenClient)"
  participant API as "Express /api"
  participant DB as "Neon PostgreSQL"

  Customer->>BookUI: Open /book
  BookUI->>API: GET /api/organizations
  API-->>BookUI: Active organizations
  Customer->>BookUI: Choose organization & service
  BookUI->>API: GET /api/services/:serviceId/counters
  BookUI->>API: GET /api/queue/:counterId
  API-->>BookUI: Counters + waiting counts
  Customer->>BookUI: Submit name & Indian mobile
  BookUI->>API: POST /api/tokens (Rate-Limited)
  API->>DB: Tx: Upsert DailyCounterSequence + Insert Token & TokenEvent
  DB-->>API: Token UUID + displayToken (C1-001)
  API-->>BookUI: 201 Created (no customerPhone returned)
  BookUI-->>Customer: Confirmation card + /track/:uuid link
```

### 2.3 Organization Registration Flow

```mermaid
sequenceDiagram
  actor Owner
  participant Clerk as "Clerk SignUp / Session"
  participant UI as "/register-organization"
  participant API as "POST /api/organizations/register"
  participant DB as "Neon PostgreSQL"

  Owner->>Clerk: Sign up / sign in
  Clerk-->>UI: Session Bearer JWT
  Owner->>UI: Submit org name, businessType, owner, email, phone
  UI->>API: POST /api/organizations/register (Bearer JWT)
  API->>DB: Verify Clerk user has no existing Staff membership
  API->>DB: Tx: Create Organization + Create ADMIN Staff record
  DB-->>API: Organization + ADMIN Staff
  API-->>UI: 201 Created
  UI-->>Owner: Redirect to /dashboard (Organization Setup unlocked)
```

### 2.4 Authentication & Authorization Flow

```mermaid
flowchart TD
  Req["Incoming HTTP Request"] --> Proxy["Next.js proxy.ts (for /dashboard)"]
  Proxy -->|"Missing Clerk Keys"| FailClosed["HTTP 503 Auth Unavailable"]
  Proxy -->|"Signed Out"| SignIn["Redirect to /sign-in"]
  Proxy -->|"Signed In"| Express["Backend API Request"]
  Express --> ClerkMW["attachClerkAuth (@clerk/express)"]
  ClerkMW --> PublicOrProtected{"Endpoint Type?"}
  PublicOrProtected -->|"Public (/services, /counters, /queue, /tokens)"| RateZod["Rate Limiter + Zod Validation"]
  PublicOrProtected -->|"Protected (/dashboard, /staff, /tokens/:id/complete, etc.)"| RequireStaff["requireStaff Middleware"]
  RequireStaff -->|"No Clerk userId"| Err401["401 UNAUTHORIZED"]
  RequireStaff -->|"No active Staff or inactive Org"| Err403["403 STAFF_NOT_REGISTERED / INACTIVE"]
  RequireStaff -->|"Active Staff Found"| RoleCheck{"ADMIN or Counter Assigned?"}
  RoleCheck -->|"Unauthorized Counter / Role"| Err403B["403 FORBIDDEN / COUNTER_ACCESS_DENIED"]
  RoleCheck -->|"Authorized"| Service["Execute Transactional Service"]
```

### 2.5 Queue Lifecycle

```mermaid
stateDiagram-v2
  [*] --> WAITING : "POST /api/tokens (Customer books)"
  WAITING --> CALLED : "POST /api/counters/:counterId/call-next (Staff FIFO)"
  WAITING --> CANCELLED : "POST /api/tokens/:id/cancel (Customer w/ phone or Staff)"
  WAITING --> SKIPPED : "POST /api/tokens/:id/skip (Staff)"
  CALLED --> COMPLETED : "POST /api/tokens/:id/complete (Staff)"
  CALLED --> SKIPPED : "POST /api/tokens/:id/skip (Staff)"
  CALLED --> CANCELLED : "POST /api/tokens/:id/cancel (Staff only)"
  COMPLETED --> [*]
  SKIPPED --> [*]
  CANCELLED --> [*]
```

### 2.6 Cancellation & Skip Recalculation Flow

```mermaid
sequenceDiagram
  actor Actor as "Customer (w/ phone) or Staff (Bearer JWT)"
  participant TrackOrDash as "/track/[tokenId] or /dashboard"
  participant API as "POST /api/tokens/:id/cancel or /skip"
  participant Tx as "PostgreSQL Tx (FOR UPDATE)"

  Actor->>TrackOrDash: Confirm Cancel or click Skip
  TrackOrDash->>API: POST /api/tokens/:id/cancel (or /skip)
  API->>Tx: SELECT Token FOR UPDATE
  Tx->>Tx: Verify org + ownership/role + non-terminal status
  Tx->>Tx: Guarded updateMany status -> CANCELLED or SKIPPED
  Tx->>Tx: Insert TokenEvent (previousStatus -> newStatus)
  Tx->>Tx: Re-query WAITING tokens FIFO & recompute position + ETA
  Tx-->>API: Updated Token + updatedQueue snapshot
  API-->>TrackOrDash: 200 OK (positions & ETAs shifted immediately)
  TrackOrDash-->>Actor: Stop polling on terminal token & update UI
```
