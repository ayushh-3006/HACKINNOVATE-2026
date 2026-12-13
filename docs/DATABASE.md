# QueueFlow Database Schema & Persistence Documentation

QueueFlow uses **PostgreSQL (Neon)** accessed through **Prisma ORM v7.10.1** (`backend/prisma.config.ts` + `@prisma/adapter-pg` + `pg.Pool` in [backend/src/config/database.ts](../backend/src/config/database.ts)).

---

## Enums

| Enum | Values | Used By |
|---|---|---|
| `StaffRole` | `ADMIN`, `STAFF` | `Staff.role` |
| `BusinessType` | `HOSPITAL`, `CLINIC`, `SALON`, `PARLOUR`, `BANK`, `GOVERNMENT`, `OTHER` | `Organization.businessType` |
| `TokenStatus` | `WAITING`, `CALLED`, `COMPLETED`, `SKIPPED`, `CANCELLED` | `Token.status`, `TokenEvent.previousStatus`, `TokenEvent.newStatus` |

---

## Models

### 1. `Organization`
- **Purpose:** Tenant root representing a clinic, hospital, salon, bank, government desk, or other service center.
- **Key Fields:** `id` (UUID PK), `name`, `slug` (`@unique`), `businessType` (default `CLINIC`), `ownerName`, `businessEmail` (`@unique`), `contactPhone`, `address` (nullable), `isActive` (default `true`), `createdAt`, `updatedAt`.
- **Relationships:** `1:N` to `Staff`, `Service`, `Counter`, and `Token` (`onDelete: Restrict`).
- **Indexes:** `@@index([isActive])`, `@@index([businessType])`, `@@index([createdAt])`.

### 2. `Staff`
- **Purpose:** Organization staff and admin operators linked to Clerk user accounts.
- **Key Fields:** `id` (UUID PK), `organizationId`, `clerkUserId` (`String? @unique` — nullable for pre-invited staff until first verified Clerk login claims it), `name`, `email`, `role` (`StaffRole`, default `STAFF`), `isActive` (default `true`), `createdAt`, `updatedAt`.
- **Constraints & Indexes:** `@@unique([organizationId, email])`; indexes on `organizationId`, `[organizationId, isActive]`, `email`, `role`, `isActive`.
- **Business Rules:** Admins cannot deactivate or demote themselves (`SELF_MODIFICATION_FORBIDDEN`).

### 3. `Service`
- **Purpose:** Service category offered by an organization (e.g., *General OPD*, *Diagnostics*).
- **Key Fields:** `id` (UUID PK), `organizationId`, `name`, `description` (nullable), `estimatedServiceMinutes` (`Int`), `isActive` (default `true`), `createdAt`, `updatedAt`.
- **Relationships:** Belongs to `Organization`; `1:N` to `Counter` and `Token` (`onDelete: Restrict`).
- **Indexes:** `organizationId`, `[organizationId, isActive]`, `isActive`.
- **Business Rules:** Cannot be deactivated while any of its counters are active (`SERVICE_HAS_ACTIVE_COUNTERS`).

### 4. `Counter`
- **Purpose:** Physical or logical service desk serving a single `Service` inside an `Organization`.
- **Key Fields:** `id` (UUID PK), `organizationId`, `name`, `counterNumber` (`Int`), `serviceId`, `assignedStaffId` (nullable), `averageServiceMinutes` (`Int`), `isActive` (default `true`), `createdAt`, `updatedAt`.
- **Constraints & Indexes:** `@@unique([organizationId, counterNumber])`; indexes on `organizationId`, `[organizationId, isActive]`, `serviceId`, `assignedStaffId`, `isActive`.
- **Relationships:** Belongs to `Organization`, `Service` (`Restrict`), and optional `Staff` (`SetNull`); `1:N` to `Token` and `DailyCounterSequence`.
- **Business Rules:** `serviceId` cannot be changed once tokens are attached (`COUNTER_HAS_TOKENS`). Inactive counters reject `POST /api/tokens` and staff queue operations.

### 5. `Token`
- **Purpose:** Customer digital queue entry tied to an organization, service, counter, and IST queue calendar date.
- **Key Fields:** `id` (UUID PK), `organizationId`, `tokenNumber` (`Int`), `displayToken` (`String`, e.g. `C1-001`), `customerName`, `customerPhone` (`String` — persisted for ownership check, excluded from public DTOs), `queueDate` (`@db.Date`), `status` (`TokenStatus`, default `WAITING`), `serviceId`, `counterId`, `calledAt` (nullable), `completedAt` (nullable), `createdAt`, `updatedAt`.
- **Constraints & Indexes:**
  - `@@unique([counterId, queueDate, tokenNumber])`
  - **PostgreSQL Partial Unique Index** (migration `20261213065854_one_called_token_per_counter_date`):
    ```sql
    CREATE UNIQUE INDEX IF NOT EXISTS "Token_one_called_per_counter_date_key"
    ON "Token" ("counterId", "queueDate")
    WHERE "status" = 'CALLED';
    ```
  - Indexes on `organizationId`, `[organizationId, status]`, `[organizationId, createdAt]`, `[organizationId, queueDate, status]`, `status`, `serviceId`, `counterId`, `queueDate`, `createdAt`, `[counterId, queueDate, status]`.

### 6. `TokenEvent`
- **Purpose:** Immutable chronological audit log of every token status change (`null -> WAITING`, `WAITING -> CALLED`, `CALLED -> COMPLETED`, `WAITING/CALLED -> SKIPPED`, `WAITING/CALLED -> CANCELLED`).
- **Key Fields:** `id` (UUID PK), `tokenId` (`onDelete: Cascade`), `previousStatus` (`TokenStatus?`), `newStatus` (`TokenStatus`), `changedByStaffId` (`String?`, `onDelete: SetNull` — `null` on initial customer booking or customer self-cancellation), `createdAt`.
- **Indexes:** `tokenId`, `changedByStaffId`, `createdAt`.

### 7. `DailyCounterSequence`
- **Purpose:** Atomic per-counter, per-IST-day sequential counter for issuing gap-free daily token numbers (`1, 2, 3, ...`) safely under concurrent load.
- **Key Fields:** `id` (UUID PK), `counterId` (`onDelete: Cascade`), `queueDate` (`@db.Date`), `lastNumber` (`Int`, default `0`), `createdAt`, `updatedAt`.
- **Constraints & Indexes:** `@@unique([counterId, queueDate])`, `@@index([queueDate])`.
- **Atomic Allocation (`bookToken`):** Runs inside `prisma.$transaction`:
  ```sql
  INSERT INTO "DailyCounterSequence" ("id", "counterId", "queueDate", "lastNumber", "createdAt", "updatedAt")
  VALUES (uuid, counterId, queueDateStr::date, 1, NOW(), NOW())
  ON CONFLICT ("counterId", "queueDate")
  DO UPDATE SET "lastNumber" = "DailyCounterSequence"."lastNumber" + 1, "updatedAt" = NOW()
  RETURNING "lastNumber"
  ```
  Formatted into `displayToken` via `C${counterNumber}-${String(tokenNumber).padStart(3, "0")}`.

---

## Entity Relationship Diagram

```mermaid
erDiagram
  Organization ||--o{ Staff : has
  Organization ||--o{ Service : offers
  Organization ||--o{ Counter : operates
  Organization ||--o{ Token : issues
  Service ||--o{ Counter : served_by
  Service ||--o{ Token : for_service
  Staff ||--o{ Counter : assigned_to
  Counter ||--o{ Token : processes
  Counter ||--o{ DailyCounterSequence : tracks
  Token ||--o{ TokenEvent : logs
  Staff ||--o{ TokenEvent : triggers
```

---

## Migration History (`backend/prisma/migrations/`)

1. `20261213063608_init_queueflow` — Initial tables (`Staff`, `Service`, `Counter`, `Token`, `TokenEvent`) and enums (`StaffRole`, `TokenStatus`).
2. `20261213065507_add_daily_counter_sequence` — Adds `DailyCounterSequence` for atomic daily counter token allocation.
3. `20261213065854_one_called_token_per_counter_date` — Adds partial unique index `"Token_one_called_per_counter_date_key"`.
4. `20261213084200_add_multi_tenant_organizations` — Adds `BusinessType`, `Organization`, multi-tenant `organizationId` foreign keys/indexes, nullable `Staff.clerkUserId`, and conditional legacy backfill.
5. `20261213100000_add_cancelled_token_status` — Adds `'CANCELLED'` to `"TokenStatus"` enum (`ALTER TYPE "TokenStatus" ADD VALUE IF NOT EXISTS 'CANCELLED'`).
