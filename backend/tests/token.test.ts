import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import app from "../src/app.js";
import { disconnectDatabase, getPrismaClient } from "../src/config/database.js";
import { bookToken } from "../src/services/token.service.js";
import { getIndiaQueueDateString } from "../src/utils/queueDate.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
}

interface BookedTokenData {
  id: string;
  tokenNumber: number;
  displayToken: string;
  customerName: string;
  status: string;
  queueDate: string;
  service: { id: string; name: string; estimatedServiceMinutes: number };
  counter: { id: string; name: string; counterNumber: number; averageServiceMinutes: number };
  createdAt: string;
}

async function requestJson<T = unknown>(
  baseUrl: string,
  path: string,
  init?: RequestInit
): Promise<{ status: number; body: ApiResponse<T> }> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await res.json()) as ApiResponse<T>;
  return { status: res.status, body };
}

describe("QueueFlow Milestone 3: Digital Token Generation", () => {
  const prisma = getPrismaClient();
  const createdServiceIds: string[] = [];
  const createdCounterIds: string[] = [];
  const createdTokenIds: string[] = [];

  let server: Server;
  let baseUrl: string;

  let organizationId: string;
  let activeService1Id: string;
  let activeService2Id: string;
  let inactiveServiceId: string;
  let counter1Id: string;
  let counter1Number: number;
  let counter2Id: string;
  let counter2Number: number;
  let counterForService2Id: string;
  let inactiveCounterId: string;

  before(async () => {
    server = app.listen(0);
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Failed to bind test server");
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const suffix = Date.now();
    const baseCounterNum = 90000 + (suffix % 9000);
    counter1Number = baseCounterNum + 1;
    counter2Number = baseCounterNum + 2;

    const org = await prisma.organization.create({
      data: {
        name: `Token Org ${suffix}`,
        slug: `token-org-${suffix}`,
        businessType: "CLINIC",
        ownerName: "Token Admin",
        businessEmail: `token-org-${suffix}@queueflow.test`,
        contactPhone: "+919800000005",
      },
    });
    organizationId = org.id;

    const [s1, s2, sInactive] = await Promise.all([
      prisma.service.create({
        data: {
          organizationId,
          name: `Token Test Service A ${suffix}`,
          estimatedServiceMinutes: 10,
          isActive: true,
        },
      }),
      prisma.service.create({
        data: {
          organizationId,
          name: `Token Test Service B ${suffix}`,
          estimatedServiceMinutes: 15,
          isActive: true,
        },
      }),
      prisma.service.create({
        data: {
          organizationId,
          name: `Token Test Inactive Service ${suffix}`,
          estimatedServiceMinutes: 10,
          isActive: false,
        },
      }),
    ]);

    activeService1Id = s1.id;
    activeService2Id = s2.id;
    inactiveServiceId = sInactive.id;
    createdServiceIds.push(s1.id, s2.id, sInactive.id);

    const [c1, c2, cSvc2, cInactive] = await Promise.all([
      prisma.counter.create({
        data: {
          organizationId,
          name: "Token Counter 1",
          counterNumber: counter1Number,
          serviceId: activeService1Id,
          averageServiceMinutes: 10,
          isActive: true,
        },
      }),
      prisma.counter.create({
        data: {
          organizationId,
          name: "Token Counter 2",
          counterNumber: counter2Number,
          serviceId: activeService1Id,
          averageServiceMinutes: 10,
          isActive: true,
        },
      }),
      prisma.counter.create({
        data: {
          organizationId,
          name: "Token Counter Svc 2",
          counterNumber: baseCounterNum + 3,
          serviceId: activeService2Id,
          averageServiceMinutes: 15,
          isActive: true,
        },
      }),
      prisma.counter.create({
        data: {
          organizationId,
          name: "Token Inactive Counter",
          counterNumber: baseCounterNum + 4,
          serviceId: activeService1Id,
          averageServiceMinutes: 10,
          isActive: false,
        },
      }),
    ]);

    counter1Id = c1.id;
    counter2Id = c2.id;
    counterForService2Id = cSvc2.id;
    inactiveCounterId = cInactive.id;
    createdCounterIds.push(c1.id, c2.id, cSvc2.id, cInactive.id);
  });

  after(async () => {
    if (createdTokenIds.length > 0) {
      await prisma.token.deleteMany({ where: { id: { in: createdTokenIds } } });
    }
    if (createdCounterIds.length > 0) {
      await prisma.dailyCounterSequence.deleteMany({
        where: { counterId: { in: createdCounterIds } },
      });
      await prisma.counter.deleteMany({ where: { id: { in: createdCounterIds } } });
    }
    if (createdServiceIds.length > 0) {
      await prisma.service.deleteMany({ where: { id: { in: createdServiceIds } } });
    }
    if (organizationId) {
      await prisma.organization.deleteMany({ where: { id: organizationId } });
    }

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
  });

  it("calculates Asia/Kolkata calendar dates independently of server timezone", () => {
    // 2026-12-13 18:29:59 UTC is 2026-12-13 23:59:59 IST
    assert.equal(getIndiaQueueDateString(new Date("2026-12-13T18:29:59.000Z")), "2026-12-13");
    // 2026-12-13 18:30:00 UTC is 2026-12-14 00:00:00 IST
    assert.equal(getIndiaQueueDateString(new Date("2026-12-13T18:30:00.000Z")), "2026-12-14");
  });

  it("rejects invalid requests, inactive services/counters, and counter-service mismatches", async () => {
    const emptyName = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "   ",
        customerPhone: "9876543210",
        serviceId: activeService1Id,
        counterId: counter1Id,
      }),
    });
    assert.equal(emptyName.status, 400);

    const invalidPhone = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Aarav",
        customerPhone: "1234567890",
        serviceId: activeService1Id,
        counterId: counter1Id,
      }),
    });
    assert.equal(invalidPhone.status, 400);

    const numericPhone = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Aarav",
        customerPhone: 9876543210,
        serviceId: activeService1Id,
        counterId: counter1Id,
      }),
    });
    assert.equal(numericPhone.status, 400);

    const invalidUuid = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Aarav",
        customerPhone: "+91 98765 43210",
        serviceId: "bad-uuid",
        counterId: counter1Id,
      }),
    });
    assert.equal(invalidUuid.status, 400);

    const missingService = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Aarav",
        customerPhone: "9876543210",
        serviceId: MISSING_UUID,
        counterId: counter1Id,
      }),
    });
    assert.equal(missingService.status, 404);

    const inactiveService = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Aarav",
        customerPhone: "9876543210",
        serviceId: inactiveServiceId,
        counterId: counter1Id,
      }),
    });
    assert.equal(inactiveService.status, 400);

    const inactiveCounter = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Aarav",
        customerPhone: "9876543210",
        serviceId: activeService1Id,
        counterId: inactiveCounterId,
      }),
    });
    assert.equal(inactiveCounter.status, 400);

    const mismatch = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Aarav",
        customerPhone: "9876543210",
        serviceId: activeService1Id,
        counterId: counterForService2Id,
      }),
    });
    assert.equal(mismatch.status, 400);
  });

  it("generates token with initial WAITING TokenEvent, independent counter sequences, and daily reset", async () => {
    const first = await requestJson<BookedTokenData>(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "  Priya Verma  ",
        customerPhone: "+91 98765-43210",
        serviceId: activeService1Id,
        counterId: counter1Id,
      }),
    });

    assert.equal(first.status, 201);
    assert.equal(first.body.success, true);
    assert.ok(first.body.data);
    assert.equal(first.body.data.tokenNumber, 1);
    assert.equal(first.body.data.displayToken, `C${counter1Number}-001`);
    assert.equal(first.body.data.customerName, "Priya Verma");
    assert.equal(first.body.data.status, "WAITING");
    assert.equal(first.body.data.queueDate, getIndiaQueueDateString());
    assert.equal("customerPhone" in first.body.data, false);
    createdTokenIds.push(first.body.data.id);

    // Verify initial WAITING TokenEvent
    const events = await prisma.tokenEvent.findMany({
      where: { tokenId: first.body.data.id },
    });
    assert.equal(events.length, 1);
    assert.equal(events[0].previousStatus, null);
    assert.equal(events[0].newStatus, "WAITING");
    assert.equal(events[0].changedByStaffId, null);

    // Independent numbering on counter 2 starts at 1
    const c2First = await requestJson<BookedTokenData>(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Rohan Mehta",
        customerPhone: "9123456789",
        serviceId: activeService1Id,
        counterId: counter2Id,
      }),
    });
    assert.equal(c2First.status, 201);
    assert.equal(c2First.body.data?.tokenNumber, 1);
    assert.equal(c2First.body.data?.displayToken, `C${counter2Number}-001`);
    createdTokenIds.push(c2First.body.data!.id);

    // Different queue date resets counter 1 numbering to 1
    const nextDayToken = await bookToken(
      {
        customerName: "Future Day User",
        customerPhone: "9876501234",
        serviceId: activeService1Id,
        counterId: counter1Id,
      },
      { queueDateOverride: "2099-01-01" }
    );
    createdTokenIds.push(nextDayToken.id);
    assert.equal(nextDayToken.tokenNumber, 1);
    assert.equal(nextDayToken.displayToken, `C${counter1Number}-001`);
    assert.equal(nextDayToken.queueDate, "2099-01-01");
  });

  it("allocates unique sequential token numbers under concurrent requests to the same counter", async () => {
    const concurrentCount = 10;
    const responses = await Promise.all(
      Array.from({ length: concurrentCount }, (_, index) =>
        requestJson<BookedTokenData>(baseUrl, "/api/tokens", {
          method: "POST",
          body: JSON.stringify({
            customerName: `Concurrent Customer ${index + 1}`,
            customerPhone: `987654321${index}`,
            serviceId: activeService1Id,
            counterId: counter1Id,
          }),
        })
      )
    );

    const tokenNumbers: number[] = [];
    for (const res of responses) {
      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.ok(res.body.data);
      createdTokenIds.push(res.body.data.id);
      tokenNumbers.push(res.body.data.tokenNumber);
    }

    const uniqueNumbers = new Set(tokenNumbers);
    assert.equal(uniqueNumbers.size, concurrentCount);

    const sorted = [...tokenNumbers].sort((a, b) => a - b);
    // Token #1 on counter1 was created in the previous test, so concurrent batch gets 2..11
    assert.deepEqual(
      sorted,
      Array.from({ length: concurrentCount }, (_, i) => i + 2)
    );
  });

  it("returns public token tracking without customerPhone and handles missing/invalid IDs", async () => {
    const booked = await requestJson<BookedTokenData>(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Sneha Nair",
        customerPhone: "9988776655",
        serviceId: activeService1Id,
        counterId: counter2Id,
      }),
    });
    assert.equal(booked.status, 201);
    const tokenId = booked.body.data!.id;
    createdTokenIds.push(tokenId);

    const tracked = await requestJson<BookedTokenData & { calledAt: null; completedAt: null }>(
      baseUrl,
      `/api/tokens/${tokenId}`
    );
    assert.equal(tracked.status, 200);
    assert.equal(tracked.body.success, true);
    assert.equal(tracked.body.data?.id, tokenId);
    assert.equal(tracked.body.data?.customerName, "Sneha Nair");
    assert.equal(tracked.body.data?.status, "WAITING");
    assert.equal("customerPhone" in (tracked.body.data ?? {}), false);

    const notFound = await requestJson(baseUrl, `/api/tokens/${MISSING_UUID}`);
    assert.equal(notFound.status, 404);

    const invalidId = await requestJson(baseUrl, "/api/tokens/invalid-uuid");
    assert.equal(invalidId.status, 400);
  });
});
