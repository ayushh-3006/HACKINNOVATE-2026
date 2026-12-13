import { after, before, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import app from "../src/app.js";
import { databaseAdapter } from "../src/config/database.js";
import { authAdapter } from "../src/middleware/auth.js";
import { getIndiaQueueDateString, toQueueDateObject } from "../src/utils/queueDate.js";

type TokenStatus = "WAITING" | "CALLED" | "COMPLETED" | "SKIPPED" | "CANCELLED";

interface StoredOrg {
  id: string;
  name: string;
  slug: string;
  businessType: "CLINIC";
  isActive: boolean;
}

interface StoredStaff {
  id: string;
  organizationId: string;
  clerkUserId: string;
  name: string;
  email: string;
  role: "ADMIN" | "STAFF";
  isActive: boolean;
}

interface StoredService {
  id: string;
  organizationId: string;
  name: string;
  estimatedServiceMinutes: number;
  isActive: boolean;
}

interface StoredCounter {
  id: string;
  organizationId: string;
  name: string;
  counterNumber: number;
  serviceId: string;
  assignedStaffId: string | null;
  averageServiceMinutes: number;
  isActive: boolean;
}

interface StoredToken {
  id: string;
  organizationId: string;
  tokenNumber: number;
  displayToken: string;
  customerName: string;
  customerPhone: string;
  queueDate: Date;
  status: TokenStatus;
  serviceId: string;
  counterId: string;
  calledAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
}

interface StoredEvent {
  id: string;
  tokenId: string;
  previousStatus: TokenStatus | null;
  newStatus: TokenStatus;
  changedByStaffId: string | null;
  createdAt: Date;
}

const ORG1_ID = "11111111-1111-4111-8111-111111111111";
const ORG2_ID = "22222222-2222-4222-8222-222222222222";
const SERVICE1_ID = "33333333-3333-4333-8333-333333333333";
const SERVICE2_ID = "44444444-4444-4444-8444-444444444444";
const COUNTER1_ID = "55555555-5555-4555-8555-555555555555";
const COUNTER2_ID = "66666666-6666-4666-8666-666666666666";
const COUNTER_ORG2_ID = "77777777-7777-4777-8777-777777777777";
const STAFF1_ID = "88888888-8888-4888-8888-888888888888";
const STAFF2_ID = "99999999-9999-4999-8999-999999999999";

function createInMemoryPrisma() {
  const orgs = new Map<string, StoredOrg>([
    [
      ORG1_ID,
      { id: ORG1_ID, name: "Care Clinic", slug: "care-clinic", businessType: "CLINIC", isActive: true },
    ],
    [
      ORG2_ID,
      { id: ORG2_ID, name: "Metro Salon", slug: "metro-salon", businessType: "CLINIC", isActive: true },
    ],
  ]);

  const staffMap = new Map<string, StoredStaff>([
    [
      STAFF1_ID,
      {
        id: STAFF1_ID,
        organizationId: ORG1_ID,
        clerkUserId: "clerk_staff_1",
        name: "Dr. Meera",
        email: "meera@care.test",
        role: "STAFF",
        isActive: true,
      },
    ],
    [
      STAFF2_ID,
      {
        id: STAFF2_ID,
        organizationId: ORG2_ID,
        clerkUserId: "clerk_staff_2",
        name: "Admin Two",
        email: "admin2@metro.test",
        role: "ADMIN",
        isActive: true,
      },
    ],
  ]);

  const services = new Map<string, StoredService>([
    [
      SERVICE1_ID,
      {
        id: SERVICE1_ID,
        organizationId: ORG1_ID,
        name: "General OPD",
        estimatedServiceMinutes: 10,
        isActive: true,
      },
    ],
    [
      SERVICE2_ID,
      {
        id: SERVICE2_ID,
        organizationId: ORG2_ID,
        name: "Hair Consultation",
        estimatedServiceMinutes: 15,
        isActive: true,
      },
    ],
  ]);

  const counters = new Map<string, StoredCounter>([
    [
      COUNTER1_ID,
      {
        id: COUNTER1_ID,
        organizationId: ORG1_ID,
        name: "Counter 1",
        counterNumber: 1,
        serviceId: SERVICE1_ID,
        assignedStaffId: STAFF1_ID,
        averageServiceMinutes: 10,
        isActive: true,
      },
    ],
    [
      COUNTER2_ID,
      {
        id: COUNTER2_ID,
        organizationId: ORG1_ID,
        name: "Counter 2",
        counterNumber: 2,
        serviceId: SERVICE1_ID,
        assignedStaffId: null,
        averageServiceMinutes: 10,
        isActive: true,
      },
    ],
    [
      COUNTER_ORG2_ID,
      {
        id: COUNTER_ORG2_ID,
        organizationId: ORG2_ID,
        name: "Salon Desk 1",
        counterNumber: 1,
        serviceId: SERVICE2_ID,
        assignedStaffId: STAFF2_ID,
        averageServiceMinutes: 15,
        isActive: true,
      },
    ],
  ]);

  const tokens = new Map<string, StoredToken>();
  const events: StoredEvent[] = [];
  const sequences = new Map<string, number>();

  let txChain: Promise<unknown> = Promise.resolve();

  function formatPublicToken(t: StoredToken) {
    const org = orgs.get(t.organizationId)!;
    const service = services.get(t.serviceId)!;
    const counter = counters.get(t.counterId)!;
    return {
      id: t.id,
      organizationId: t.organizationId,
      tokenNumber: t.tokenNumber,
      displayToken: t.displayToken,
      customerName: t.customerName,
      status: t.status,
      queueDate: t.queueDate,
      calledAt: t.calledAt,
      completedAt: t.completedAt,
      createdAt: t.createdAt,
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        businessType: org.businessType,
      },
      service: {
        id: service.id,
        name: service.name,
        estimatedServiceMinutes: service.estimatedServiceMinutes,
      },
      counter: {
        id: counter.id,
        name: counter.name,
        counterNumber: counter.counterNumber,
        averageServiceMinutes: counter.averageServiceMinutes,
      },
    };
  }

  function matchesWhere(t: StoredToken, where: Record<string, unknown>): boolean {
    if (where.id && t.id !== where.id) return false;
    if (where.organizationId && t.organizationId !== where.organizationId) return false;
    if (where.counterId && t.counterId !== where.counterId) return false;
    if (where.status && t.status !== where.status) return false;
    if (where.queueDate instanceof Date) {
      if (t.queueDate.getTime() !== where.queueDate.getTime()) return false;
    }
    if (Array.isArray(where.OR)) {
      const orMatched = where.OR.some((branch: Record<string, unknown>) => {
        const createdCond = branch.createdAt as { lt?: Date } | Date | undefined;
        const tokenNumCond = branch.tokenNumber as { lt?: number } | undefined;
        if (createdCond && typeof createdCond === "object" && "lt" in createdCond && createdCond.lt) {
          return t.createdAt.getTime() < createdCond.lt.getTime();
        }
        if (createdCond instanceof Date && tokenNumCond?.lt !== undefined) {
          return (
            t.createdAt.getTime() === createdCond.getTime() && t.tokenNumber < tokenNumCond.lt
          );
        }
        return false;
      });
      if (!orMatched) return false;
    }
    return true;
  }

  const db = {
    staff: {
      findUnique: async ({ where }: { where: { clerkUserId?: string } }) => {
        const found = Array.from(staffMap.values()).find((s) => s.clerkUserId === where.clerkUserId);
        if (!found) return null;
        return { ...found, organization: orgs.get(found.organizationId)! };
      },
    },
    service: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const s = services.get(where.id);
        if (!s) return null;
        return { ...s, organization: orgs.get(s.organizationId)! };
      },
    },
    counter: {
      findUnique: async ({ where }: { where: { id: string } }) => counters.get(where.id) ?? null,
      findFirst: async ({ where }: { where: { id: string } }) => {
        const c = counters.get(where.id);
        if (!c) return null;
        return {
          ...c,
          organization: orgs.get(c.organizationId)!,
          service: services.get(c.serviceId)!,
        };
      },
    },
    token: {
      create: async ({ data }: { data: Omit<StoredToken, "id" | "createdAt"> }) => {
        const id = randomUUID();
        const createdAt = new Date(Date.now() + tokens.size);
        const row: StoredToken = { ...data, id, createdAt };
        tokens.set(id, row);
        return row;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const t = tokens.get(where.id);
        return t ? formatPublicToken(t) : null;
      },
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const t = tokens.get(where.id);
        if (!t) throw new Error("Not found");
        return formatPublicToken(t);
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const list = Array.from(tokens.values()).filter((t) => matchesWhere(t, where));
        return list[0] ? formatPublicToken(list[0]) : null;
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        return Array.from(tokens.values())
          .filter((t) => matchesWhere(t, where))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.tokenNumber - b.tokenNumber)
          .map((t) => ({
            id: t.id,
            tokenNumber: t.tokenNumber,
            displayToken: t.displayToken,
            customerName: t.customerName,
            status: t.status,
            calledAt: t.calledAt,
            createdAt: t.createdAt,
          }));
      },
      count: async ({ where }: { where: Record<string, unknown> }) =>
        Array.from(tokens.values()).filter((t) => matchesWhere(t, where)).length,
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Partial<StoredToken>;
      }) => {
        let count = 0;
        for (const t of tokens.values()) {
          if (matchesWhere(t, where)) {
            Object.assign(t, data);
            count += 1;
          }
        }
        return { count };
      },
    },
    tokenEvent: {
      create: async ({
        data,
      }: {
        data: {
          tokenId: string;
          previousStatus: TokenStatus | null;
          newStatus: TokenStatus;
          changedByStaffId: string | null;
        };
      }) => {
        const row: StoredEvent = {
          id: randomUUID(),
          ...data,
          createdAt: new Date(Date.now() + events.length),
        };
        events.push(row);
        return row;
      },
      findMany: async ({ where }: { where: { tokenId: string } }) =>
        events
          .filter((e) => e.tokenId === where.tokenId)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((e) => ({
            ...e,
            changedByStaff: e.changedByStaffId
              ? { name: staffMap.get(e.changedByStaffId)?.name ?? null }
              : null,
          })),
    },
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join("?");
      if (sql.includes('INSERT INTO "DailyCounterSequence"')) {
        const counterId = String(values[1]);
        const dateStr = String(values[2]);
        const seqKey = `${counterId}:${dateStr}`;
        const next = (sequences.get(seqKey) ?? 0) + 1;
        sequences.set(seqKey, next);
        return [{ lastNumber: next }];
      }
      if (sql.includes('FROM "Counter"')) {
        const counterId = String(values[0]);
        const c = counters.get(counterId);
        return c ? [c] : [];
      }
      if (sql.includes('FROM "Token"') && sql.includes('WHERE "id" =')) {
        const tokenId = String(values[0]);
        const t = tokens.get(tokenId);
        return t ? [{ ...t }] : [];
      }
      if (sql.includes('FROM "Token"') && sql.includes(`"status" = 'WAITING'`)) {
        const orgId = String(values[0]);
        const counterId = String(values[1]);
        const queueDate = toQueueDateObject(String(values[2]));
        const waiting = Array.from(tokens.values())
          .filter(
            (t) =>
              t.organizationId === orgId &&
              t.counterId === counterId &&
              t.queueDate.getTime() === queueDate.getTime() &&
              t.status === "WAITING"
          )
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.tokenNumber - b.tokenNumber);
        return waiting[0] ? [{ id: waiting[0].id }] : [];
      }
      return [];
    },
    $transaction: async <T>(fn: (tx: typeof db) => Promise<T>): Promise<T> => {
      const next = txChain.then(() => fn(db));
      txChain = next.catch(() => undefined);
      return next;
    },
  };

  return {
    db,
    reset() {
      tokens.clear();
      events.length = 0;
      sequences.clear();
    },
  };
}

async function reqJson<T = unknown>(baseUrl: string, path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await res.json()) as {
    success: boolean;
    data?: T;
    error?: { code?: string; message?: string };
  };
  return { status: res.status, body };
}

describe("QueueFlow Challenge: Automatic Queue Recalculation on Cancel & Skip", () => {
  let server: Server;
  let baseUrl: string;
  let activeClerkUserId: string | null = null;
  let resetStore: () => void;

  before(async () => {
    const fakeStore = createInMemoryPrisma();
    resetStore = fakeStore.reset;
    mock.method(databaseAdapter, "getClient", () => fakeStore.db as never);
    mock.method(authAdapter, "isConfigured", () => true);
    mock.method(authAdapter, "getUserId", () => activeClerkUserId);

    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Failed to bind server");
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  beforeEach(() => {
    activeClerkUserId = null;
    resetStore();
  });

  after(async () => {
    mock.restoreAll();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("handles customer cancel, WAITING/CALLED skip, position/ETA recalculation, ownership, concurrency, history, and tenant isolation", async () => {
    const book = (name: string, phone: string, serviceId: string, counterId: string) =>
      reqJson<{ id: string; displayToken: string; tokenNumber: number; status: TokenStatus }>(
        baseUrl,
        "/api/tokens",
        {
          method: "POST",
          body: JSON.stringify({ customerName: name, customerPhone: phone, serviceId, counterId }),
        }
      );

    // Book 4 tokens on counter1 (org1), 1 on counter2 (org1), and 1 on counterOrg2 (org2)
    const [t1, t2, t3, t4, otherCounter, otherOrg] = await Promise.all([
      book("T1", "9811111111", SERVICE1_ID, COUNTER1_ID),
      book("T2", "9822222222", SERVICE1_ID, COUNTER1_ID),
      book("T3", "9833333333", SERVICE1_ID, COUNTER1_ID),
      book("T4", "9844444444", SERVICE1_ID, COUNTER1_ID),
      book("OtherCounter", "9855555555", SERVICE1_ID, COUNTER2_ID),
      book("OtherOrg", "9866666666", SERVICE2_ID, COUNTER_ORG2_ID),
    ]);

    for (const r of [t1, t2, t3, t4, otherCounter, otherOrg]) {
      assert.equal(r.status, 201);
    }

    const t1Id = t1.body.data!.id;
    const t2Id = t2.body.data!.id;
    const t3Id = t3.body.data!.id;
    const t4Id = t4.body.data!.id;
    const otherCounterId = otherCounter.body.data!.id;
    const otherOrgTokenId = otherOrg.body.data!.id;

    // 1. Unauthorized / wrong phone customer cancel rejected
    activeClerkUserId = null;
    const noAuthNoPhone = await reqJson(baseUrl, `/api/tokens/${t2Id}/cancel`, { method: "POST" });
    assert.equal(noAuthNoPhone.status, 401);

    const wrongPhone = await reqJson(baseUrl, `/api/tokens/${t2Id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "9899999999" }),
    });
    assert.equal(wrongPhone.status, 403);
    assert.equal(wrongPhone.body.error?.code, "TOKEN_OWNERSHIP_VERIFICATION_FAILED");

    // 2. Customer cancels WAITING token T2 -> CANCELLED & disappears from queue
    const cancelT2 = await reqJson<{
      status: TokenStatus;
      queuePosition: number | null;
      estimatedWaitMinutes: number | null;
      updatedQueue: {
        queueDate: string;
        totalWaiting: number;
        waitingTokens: Array<{ id: string; queuePosition: number; estimatedWaitMinutes: number }>;
      };
    }>(baseUrl, `/api/tokens/${t2Id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "+91 9822222222" }),
    });
    assert.equal(cancelT2.status, 200);
    assert.equal(cancelT2.body.data?.status, "CANCELLED");
    assert.equal(cancelT2.body.data?.queuePosition, null);
    assert.equal(cancelT2.body.data?.estimatedWaitMinutes, null);
    assert.equal(cancelT2.body.data?.updatedQueue.queueDate, getIndiaQueueDateString());
    assert.deepEqual(
      cancelT2.body.data?.updatedQueue.waitingTokens.map((w) => [
        w.id,
        w.queuePosition,
        w.estimatedWaitMinutes,
      ]),
      [
        [t1Id, 1, 0],
        [t3Id, 2, 10],
        [t4Id, 3, 20],
      ]
    );

    // 3. Tracking remaining tokens reflects recalculated position and ETA
    const t3Track = await reqJson<{ queuePosition: number; estimatedWaitMinutes: number }>(
      baseUrl,
      `/api/tokens/${t3Id}`
    );
    assert.equal(t3Track.body.data?.queuePosition, 2);
    assert.equal(t3Track.body.data?.estimatedWaitMinutes, 10);

    // 4. Repeat cancellation of already CANCELLED token rejected (409)
    const repeatCancel = await reqJson(baseUrl, `/api/tokens/${t2Id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "9822222222" }),
    });
    assert.equal(repeatCancel.status, 409);

    // 5. Cross-org staff cannot skip or cancel org1 tokens (403)
    activeClerkUserId = "clerk_staff_2";
    const crossOrgSkip = await reqJson(baseUrl, `/api/tokens/${t1Id}/skip`, { method: "POST" });
    assert.equal(crossOrgSkip.status, 403);

    // 6. Staff skips WAITING token T1 -> SKIPPED, remaining positions/ETAs shift automatically
    activeClerkUserId = "clerk_staff_1";
    const skipT1 = await reqJson<{
      status: TokenStatus;
      updatedQueue: {
        waitingTokens: Array<{ id: string; queuePosition: number; estimatedWaitMinutes: number }>;
      };
    }>(baseUrl, `/api/tokens/${t1Id}/skip`, { method: "POST" });
    assert.equal(skipT1.status, 200);
    assert.equal(skipT1.body.data?.status, "SKIPPED");
    assert.deepEqual(
      skipT1.body.data?.updatedQueue.waitingTokens.map((w) => [
        w.id,
        w.queuePosition,
        w.estimatedWaitMinutes,
      ]),
      [
        [t3Id, 1, 0],
        [t4Id, 2, 10],
      ]
    );

    // 7. Call Next promotes T3 (FIFO after T1 skipped and T2 cancelled), customer cannot cancel CALLED T3
    const callT3 = await reqJson<{ id: string; status: TokenStatus }>(
      baseUrl,
      `/api/counters/${COUNTER1_ID}/call-next`,
      { method: "POST" }
    );
    assert.equal(callT3.status, 200);
    assert.equal(callT3.body.data?.id, t3Id);
    assert.equal(callT3.body.data?.status, "CALLED");

    activeClerkUserId = null;
    const customerCancelCalled = await reqJson(baseUrl, `/api/tokens/${t3Id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "9833333333" }),
    });
    assert.equal(customerCancelCalled.status, 409);
    assert.equal(customerCancelCalled.body.error?.code, "TOKEN_ALREADY_CALLED");

    // 8. Staff completes T3, then cancelling COMPLETED T3 is rejected (409)
    activeClerkUserId = "clerk_staff_1";
    const completeT3 = await reqJson(baseUrl, `/api/tokens/${t3Id}/complete`, { method: "POST" });
    assert.equal(completeT3.status, 200);

    activeClerkUserId = null;
    const cancelCompleted = await reqJson(baseUrl, `/api/tokens/${t3Id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "9833333333" }),
    });
    assert.equal(cancelCompleted.status, 409);

    // 9. Concurrent cancel + skip on WAITING token T4 -> one succeeds (200), one fails (409)
    activeClerkUserId = "clerk_staff_1";
    const [raceCancel, raceSkip] = await Promise.all([
      reqJson(baseUrl, `/api/tokens/${t4Id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ customerPhone: "9844444444" }),
      }),
      reqJson(baseUrl, `/api/tokens/${t4Id}/skip`, { method: "POST" }),
    ]);
    assert.deepEqual([raceCancel.status, raceSkip.status].sort((a, b) => a - b), [200, 409]);

    // 10. Token history records WAITING -> CANCELLED for T2
    activeClerkUserId = "clerk_staff_1";
    const historyT2 = await reqJson<{
      history: Array<{ previousStatus: TokenStatus | null; newStatus: TokenStatus }>;
    }>(baseUrl, `/api/tokens/${t2Id}/history`);
    assert.equal(historyT2.status, 200);
    assert.deepEqual(
      historyT2.body.data?.history.map((h) => [h.previousStatus, h.newStatus]),
      [
        [null, "WAITING"],
        ["WAITING", "CANCELLED"],
      ]
    );

    // 11. Other counter and other organization queues remain completely unchanged
    const [otherCounterTrack, otherOrgTrack] = await Promise.all([
      reqJson<{ status: TokenStatus; queuePosition: number }>(
        baseUrl,
        `/api/tokens/${otherCounterId}`
      ),
      reqJson<{ status: TokenStatus; queuePosition: number }>(
        baseUrl,
        `/api/tokens/${otherOrgTokenId}`
      ),
    ]);
    assert.equal(otherCounterTrack.body.data?.status, "WAITING");
    assert.equal(otherCounterTrack.body.data?.queuePosition, 1);
    assert.equal(otherOrgTrack.body.data?.status, "WAITING");
    assert.equal(otherOrgTrack.body.data?.queuePosition, 1);
  });

  it("handles 5 waiting tokens cancel/skip at position 2 and safely frees CALLED slot on staff cancel/skip", async () => {
    const book = (name: string, phone: string) =>
      reqJson<{ id: string; status: TokenStatus }>(baseUrl, "/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          customerName: name,
          customerPhone: phone,
          serviceId: SERVICE1_ID,
          counterId: COUNTER1_ID,
        }),
      });

    // Scenario A: 5 waiting tokens, customer cancels token 2
    const fiveForCancel = await Promise.all([
      book("A1", "9800000001"),
      book("A2", "9800000002"),
      book("A3", "9800000003"),
      book("A4", "9800000004"),
      book("A5", "9800000005"),
    ]);
    const cancelIds = fiveForCancel.map((r) => r.body.data!.id);

    const cancelPos2 = await reqJson<{
      updatedQueue: {
        totalWaiting: number;
        waitingTokens: Array<{ id: string; queuePosition: number; estimatedWaitMinutes: number }>;
      };
    }>(baseUrl, `/api/tokens/${cancelIds[1]}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "9800000002" }),
    });
    assert.equal(cancelPos2.status, 200);
    assert.equal(cancelPos2.body.data?.updatedQueue.totalWaiting, 4);
    assert.deepEqual(
      cancelPos2.body.data?.updatedQueue.waitingTokens.map((t) => [
        t.id,
        t.queuePosition,
        t.estimatedWaitMinutes,
      ]),
      [
        [cancelIds[0], 1, 0],
        [cancelIds[2], 2, 10],
        [cancelIds[3], 3, 20],
        [cancelIds[4], 4, 30],
      ]
    );

    // Scenario B: Staff calls A1 (CALLED) -> ETAs reflect ~10m remaining serving time, then staff cancels CALLED A1
    activeClerkUserId = "clerk_staff_1";
    const callA1 = await reqJson<{ id: string; status: TokenStatus }>(
      baseUrl,
      `/api/counters/${COUNTER1_ID}/call-next`,
      { method: "POST" }
    );
    assert.equal(callA1.status, 200);
    assert.equal(callA1.body.data?.id, cancelIds[0]);

    const a3WhileCalled = await reqJson<{ queuePosition: number; estimatedWaitMinutes: number }>(
      baseUrl,
      `/api/tokens/${cancelIds[2]}`
    );
    assert.equal(a3WhileCalled.body.data?.queuePosition, 1);
    assert.equal(a3WhileCalled.body.data?.estimatedWaitMinutes, 10);

    const staffCancelCalled = await reqJson<{
      status: TokenStatus;
      updatedQueue: {
        calledToken: unknown;
        waitingTokens: Array<{ id: string; queuePosition: number; estimatedWaitMinutes: number }>;
      };
    }>(baseUrl, `/api/tokens/${cancelIds[0]}/cancel`, { method: "POST" });
    assert.equal(staffCancelCalled.status, 200);
    assert.equal(staffCancelCalled.body.data?.status, "CANCELLED");
    assert.equal(staffCancelCalled.body.data?.updatedQueue.calledToken, null);
    assert.deepEqual(
      staffCancelCalled.body.data?.updatedQueue.waitingTokens.map((t) => [
        t.id,
        t.queuePosition,
        t.estimatedWaitMinutes,
      ]),
      [
        [cancelIds[2], 1, 0],
        [cancelIds[3], 2, 10],
        [cancelIds[4], 3, 20],
      ]
    );

    // Counter slot is free: staff can immediately call next (A3)
    const callA3 = await reqJson<{ id: string; status: TokenStatus }>(
      baseUrl,
      `/api/counters/${COUNTER1_ID}/call-next`,
      { method: "POST" }
    );
    assert.equal(callA3.status, 200);
    assert.equal(callA3.body.data?.id, cancelIds[2]);

    // Staff skips currently CALLED A3 -> slot released, A4/A5 shift, Call Next promotes A4
    const skipCalledA3 = await reqJson<{
      status: TokenStatus;
      updatedQueue: {
        calledToken: unknown;
        waitingTokens: Array<{ id: string; queuePosition: number; estimatedWaitMinutes: number }>;
      };
    }>(baseUrl, `/api/tokens/${cancelIds[2]}/skip`, { method: "POST" });
    assert.equal(skipCalledA3.status, 200);
    assert.equal(skipCalledA3.body.data?.status, "SKIPPED");
    assert.equal(skipCalledA3.body.data?.updatedQueue.calledToken, null);
    assert.deepEqual(
      skipCalledA3.body.data?.updatedQueue.waitingTokens.map((t) => [
        t.id,
        t.queuePosition,
        t.estimatedWaitMinutes,
      ]),
      [
        [cancelIds[3], 1, 0],
        [cancelIds[4], 2, 10],
      ]
    );

    const callA4 = await reqJson<{ id: string }>(
      baseUrl,
      `/api/counters/${COUNTER1_ID}/call-next`,
      { method: "POST" }
    );
    assert.equal(callA4.status, 200);
    assert.equal(callA4.body.data?.id, cancelIds[3]);

    // Scenario C: Reset queue and test 5 waiting tokens with skip at position 2
    resetStore();
    const fiveForSkip = await Promise.all([
      book("B1", "9800000011"),
      book("B2", "9800000012"),
      book("B3", "9800000013"),
      book("B4", "9800000014"),
      book("B5", "9800000015"),
    ]);
    const skipIds = fiveForSkip.map((r) => r.body.data!.id);

    activeClerkUserId = "clerk_staff_1";
    const skipPos2 = await reqJson<{
      status: TokenStatus;
      updatedQueue: {
        totalWaiting: number;
        waitingTokens: Array<{ id: string; queuePosition: number; estimatedWaitMinutes: number }>;
      };
    }>(baseUrl, `/api/tokens/${skipIds[1]}/skip`, { method: "POST" });
    assert.equal(skipPos2.status, 200);
    assert.equal(skipPos2.body.data?.status, "SKIPPED");
    assert.equal(skipPos2.body.data?.updatedQueue.totalWaiting, 4);
    assert.deepEqual(
      skipPos2.body.data?.updatedQueue.waitingTokens.map((t) => [
        t.id,
        t.queuePosition,
        t.estimatedWaitMinutes,
      ]),
      [
        [skipIds[0], 1, 0],
        [skipIds[2], 2, 10],
        [skipIds[3], 3, 20],
        [skipIds[4], 4, 30],
      ]
    );
  });
});
