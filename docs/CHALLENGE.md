# Challenge Specification & Implementation: Automatic Queue Update on Cancel or Skip

**Challenge Statement:** *"Automatically update the queue when a token is cancelled or skipped."*

---

## 1. Problem & Why Queue Recalculation Matters

In real-world clinics, hospitals, salons, and service centers, visitors frequently leave before their turn or fail to appear when called. If cancelled or skipped tokens remain counted in the active waiting queue:
- Visitors behind them see inflated queue positions and inaccurate waiting-time estimates.
- Reception displays show phantom queues and counters stall on absent visitors.
- Staff either lose time clearing stale entries manually or must rebuild queue ordering by hand.

QueueFlow ensures that whenever any active token is **cancelled** or **skipped**, it immediately exits the active queue and every remaining waiting customer automatically receives their updated FIFO position and estimated waiting time.

---

## 2. Example Walkthrough

Consider Counter 1 with an average service time of 10 minutes per customer (assuming `A-001` was just called):

**Before (`A-002` is cancelled):**
- `A-001`: `CALLED` / Serving at Counter 1
- `A-002`: `WAITING` (Queue Position `#1`, ~10 min wait)
- `A-003`: `WAITING` (Queue Position `#2`, ~20 min wait)
- `A-004`: `WAITING` (Queue Position `#3`, ~30 min wait)

**Customer (with booking mobile verification) or Staff cancels `A-002`:**

**After:**
- `A-001`: `CALLED` / Serving at Counter 1 (unchanged)
- `A-002`: `CANCELLED` (excluded from active waiting list; `queuePosition: null`, `estimatedWaitMinutes: null`)
- `A-003`: `WAITING` — **Next in queue** (Queue Position `#1`, ~10 min wait)
- `A-004`: `WAITING` — (Queue Position `#2`, ~20 min wait)

The same automatic position/ETA shift occurs if staff marks `A-002` as **`SKIPPED`**.

---

## 3. Verified Implementation Details

### 3.1 Token Lifecycle & States
- `TokenStatus` ([schema.prisma](../backend/prisma/schema.prisma)): `WAITING`, `CALLED`, `COMPLETED`, `SKIPPED`, `CANCELLED` (added in migration `20261213100000_add_cancelled_token_status`).
- Every transition creates an immutable [TokenEvent](../backend/prisma/schema.prisma) recording `previousStatus`, `newStatus`, and `changedByStaffId` (`null` for customer self-cancellation; staff UUID for staff/admin actions).

### 3.2 Cancellation Behavior ([`cancelToken`](../backend/src/services/queue.service.ts))
- **Endpoint:** `POST /api/tokens/:id/cancel` (rate-limited at 15 requests / 10 min per IP).
- **Customer Ownership Verification:** Unauthenticated customers must submit `{ customerPhone }` matching the token's booking phone (normalized 10-digit Indian mobile compared with `crypto.timingSafeEqual`). Mismatches return `403 TOKEN_OWNERSHIP_VERIFICATION_FAILED`; missing auth and phone return `401 CUSTOMER_VERIFICATION_REQUIRED`.
- **Safe Rules for `CALLED` Tokens:**
  - Customers can **only** cancel `WAITING` tokens (`CALLED` tokens return `409 TOKEN_ALREADY_CALLED`, directing the visitor to counter staff).
  - Authorized `ADMIN` or counter-assigned `STAFF` can cancel both `WAITING` and `CALLED` tokens (`assertCounterAuthorization` enforces tenant, counter assignment, and active counter status).
- **Terminal Protection:** Already `COMPLETED`, `SKIPPED`, or `CANCELLED` tokens reject cancellation with `409 INVALID_STATUS_TRANSITION`.

### 3.3 Skip Behavior ([`skipToken`](../backend/src/services/queue.service.ts))
- **Endpoint:** `POST /api/tokens/:id/skip` (Clerk `STAFF`/`ADMIN` + counter authorization).
- Supports skipping both **`WAITING`** and **`CALLED`** tokens, preserving `previousStatus` in `TokenEvent`.
- Terminal tokens (`COMPLETED`, `SKIPPED`, `CANCELLED`) reject skipping with `409 INVALID_STATUS_TRANSITION`.

### 3.4 Automatic Position & ETA Recalculation
Rather than mutating mutable `position` integers across dozens of database rows on every leave event, QueueFlow keeps positions normalized by calculating them dynamically from authoritative DB state inside `(organizationId, counterId, queueDate)`:
1. Active queue queries (`getCounterQueue`, `callNextToken`, `getPublicTokenById`, `fetchCounterQueueSnapshot`) filter strictly for `status = 'WAITING'` and order FIFO by `createdAt ASC, tokenNumber ASC`.
2. When a token becomes `CANCELLED` or `SKIPPED`, it immediately stops matching `status = 'WAITING'` (and `status = 'CALLED'` if it was serving).
3. Each remaining `WAITING` token dynamically computes:
   - `queuePosition = aheadCount + 1`
   - `estimatedWaitMinutes = remainingCurrentMinutes + (aheadCount * counter.averageServiceMinutes)`
   where `remainingCurrentMinutes = max(0, ceil(averageServiceMinutes - elapsedSinceCalledAt))` if a token is currently `CALLED`, or `0` if idle.
4. Both `POST /api/tokens/:id/cancel` and `POST /api/tokens/:id/skip` return the recalculated `updatedQueue` snapshot (`calledToken`, `totalWaiting`, `waitingTokens` with `queuePosition` & `estimatedWaitMinutes`) inside the same transaction.

### 3.5 `CALLED` Token Handling (No Automatic Next-Token Promotion)
When a `CALLED` token is cancelled or skipped by staff, its serving slot is cleared immediately, **and the next waiting token is NOT automatically called**. Staff maintain explicit operational readiness control via **Call Next** (`POST /api/counters/:counterId/call-next`), preventing false announcements when a counter needs a pause or cleanup.

---

## 4. Concurrency & Transaction Safety

- Every cancel, skip, and complete operation opens `prisma.$transaction`, locks the target `Token` row via `SELECT ... FOR UPDATE`, checks current status, and applies `updateMany` with `where: { id, organizationId, counterId, status: existing.status }`.
- Simultaneous cancel + skip (or double cancel) requests serialize cleanly: one succeeds (`200 OK`) and the second receives `409`.
- Cross-counter and cross-organization isolation is preserved via `organizationId` and `counterId` filtering and `DailyCounterSequence` remains monotonically unique (`@@unique([counterId, queueDate, tokenNumber])`).

---

## 5. Frontend Integration

- **Customer Tracking ([TrackTokenClient.tsx](../frontend/src/components/customer/TrackTokenClient.tsx)):** Displays **Cancel Token** only when cancellation is permitted (`WAITING`, or `CALLED` for signed-in staff), requires confirmation + mobile number input, updates token and `counterQueue` state in place without full-page reload, shows clear success/error feedback, and stops `7s` polling on terminal statuses.
- **Public Queue Board ([PublicQueueClient.tsx](../frontend/src/components/customer/PublicQueueClient.tsx)):** Reflects updated waiting positions and ETAs from `GET /api/queue/:counterId` polling (`8s`).
- **Staff Dashboard ([StaffDashboardClient.tsx](../frontend/src/components/dashboard/StaffDashboardClient.tsx)):** Enables **Skip** and **Cancel** on both `WAITING` and `CALLED` tokens, includes `CANCELLED` status filtering, and refreshes overview KPIs, counter snapshots, and recent tokens cleanly via `triggerReload()`.

---

## 6. Test Coverage & Verified Status

| Scenario | Verified in `cancel-skip-unit.test.ts` (Mocked Prisma + Real Express HTTP) | Coverage in `queue.test.ts` (PostgreSQL Integration) |
|---|---|---|
| Customer cancels `WAITING` token (`CANCELLED`) | **PASS** | Written (not run against Neon) |
| Cancelled token removed from waiting queue | **PASS** | Written (not run against Neon) |
| Remaining queue positions recalculate | **PASS** | Written (not run against Neon) |
| Remaining ETAs recalculate | **PASS** | Written (not run against Neon) |
| Staff skips `WAITING` token (`SKIPPED`) | **PASS** | Written (not run against Neon) |
| Remaining positions & ETAs update after skip | **PASS** | Written (not run against Neon) |
| `COMPLETED` token cancellation rejected (`409`) | **PASS** | Written (not run against Neon) |
| Repeat cancellation rejected (`409`) | **PASS** | Written (not run against Neon) |
| Unauthorized customer wrong/missing phone rejected (`401`/`403`) | **PASS** | Written (not run against Neon) |
| Customer cancelling `CALLED` token rejected (`409`) | **PASS** | Written (not run against Neon) |
| Concurrent cancel + skip serialized cleanly (`200` + `409`) | **PASS** | Written (not run against Neon) |
| `TokenEvent` history recorded | **PASS** | Written (not run against Neon) |
| Other counter & organization queues unchanged | **PASS** | Written (not run against Neon) |

### Known Limitations
- **Database Integration Execution Pending:** `backend/tests/queue.test.ts` requires a dedicated non-production PostgreSQL test database; live execution against production Neon was intentionally skipped.
- **Polling Latency on Passive Tabs:** Other passive customer `/track/[tokenId]` and `/queue` tabs observe updates on their next `7s`/`8s` poll cycle rather than instant push (WebSockets/SSE not implemented).
