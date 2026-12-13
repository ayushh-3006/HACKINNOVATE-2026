import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import express from "express";
import app from "../src/app.js";
import { disconnectDatabase, getPrismaClient } from "../src/config/database.js";
import {
  getDashboardCountersController,
  getDashboardOverviewController,
  getRecentTokensController,
} from "../src/controllers/dashboard.controller.js";
import { getTokenHistoryController } from "../src/controllers/token.controller.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { notFoundHandler } from "../src/middleware/notFound.js";
import { validateRequest } from "../src/middleware/validate.js";
import {
  getIndiaDateRangeUtcBounds,
  getIndiaQueueDateString,
  toQueueDateObject,
} from "../src/utils/queueDate.js";
import {
  dashboardDateRangeQuerySchema,
  recentTokensQuerySchema,
} from "../src/validators/dashboard.validator.js";
import { tokenIdParamSchema } from "../src/validators/token.validator.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
}

interface OverviewDto {
  dateRange: { from: string; to: string };
  totalTokens: number;
  waitingTokens: number;
  servingTokens: number;
  completedTokens: number;
  skippedTokens: number;
  activeServices: number;
  activeCounters: number;
  activeStaff: number;
}

interface CounterSnapshotDto {
  counterId: string;
  counterName: string;
  counterNumber: number;
  serviceName: string;
  assignedStaffName: string | null;
  currentCalledToken: {
    id: string;
    tokenNumber: number;
    displayToken: string;
    customerName: string;
    status: string;
    calledAt: string | null;
  } | null;
  waitingTokens: number;
  completedTokens: number;
  skippedTokens: number;
  averageServiceMinutes: number;
}

interface RecentTokensDto {
  items: Array<{
    id: string;
    displayToken: string;
    customerName: string;
    status: string;
    serviceName: string;
    counterName: string;
    createdAt: string;
  }>;
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

interface TokenHistoryDto {
  token: {
    id: string;
    displayToken: string;
    customerName: string;
    status: string;
    queueDate: string;
  };
  history: Array<{
    id: string;
    previousStatus: string | null;
    newStatus: string;
    createdAt: string;
    staffName: string | null;
  }>;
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

function buildAuthenticatedTestApp(getActor: () => { id: string; organizationId: string }) {
  const testApp = express();
  testApp.use(express.json());
  testApp.use((req, _res, next) => {
    const actor = getActor();
    req.staff = {
      id: actor.id,
      organizationId: actor.organizationId,
      clerkUserId: "test_clerk_dash",
      name: "Dashboard Staff Member",
      email: "dash@queueflow.test",
      role: "STAFF",
      isActive: true,
      organization: {
        id: actor.organizationId,
        name: "Dashboard Test Org",
        slug: "dash-test-org",
        businessType: "CLINIC",
        isActive: true,
      },
    };
    next();
  });

  testApp.get(
    "/api/dashboard/overview",
    validateRequest({ query: dashboardDateRangeQuerySchema }),
    getDashboardOverviewController
  );
  testApp.get(
    "/api/dashboard/counters",
    validateRequest({ query: dashboardDateRangeQuerySchema }),
    getDashboardCountersController
  );
  testApp.get(
    "/api/dashboard/recent-tokens",
    validateRequest({ query: recentTokensQuerySchema }),
    getRecentTokensController
  );
  testApp.get(
    "/api/tokens/:id/history",
    validateRequest({ params: tokenIdParamSchema }),
    getTokenHistoryController
  );

  testApp.use(notFoundHandler);
  testApp.use(errorHandler);
  return testApp;
}

describe("QueueFlow Milestone 5: Dashboard & Token History APIs", () => {
  const prisma = getPrismaClient();
  const createdServiceIds: string[] = [];
  const createdCounterIds: string[] = [];
  const createdStaffIds: string[] = [];
  const createdTokenIds: string[] = [];

  let realServer: Server;
  let realBaseUrl: string;
  let testServer: Server;
  let testBaseUrl: string;

  let organizationId: string;
  let service1Id: string;
  let service2Id: string;
  let counter1Id: string;
  let counter2Id: string;
  let staffId: string;
  let historyTokenId: string;
  let todayCalledTokenId: string;

  before(async () => {
    realServer = app.listen(0);
    const realAddr = realServer.address();
    if (!realAddr || typeof realAddr === "string") {
      throw new Error("Failed to bind real test server");
    }
    realBaseUrl = `http://127.0.0.1:${realAddr.port}`;

    const authedApp = buildAuthenticatedTestApp(() => ({ id: staffId, organizationId }));
    testServer = authedApp.listen(0);
    const testAddr = testServer.address();
    if (!testAddr || typeof testAddr === "string") {
      throw new Error("Failed to bind authed test server");
    }
    testBaseUrl = `http://127.0.0.1:${testAddr.port}`;

    const suffix = Date.now();
    const baseNum = 60000 + (suffix % 9000);

    const org = await prisma.organization.create({
      data: {
        name: `Dash Org ${suffix}`,
        slug: `dash-org-${suffix}`,
        businessType: "CLINIC",
        ownerName: "Dash Admin",
        businessEmail: `dash-org-${suffix}@queueflow.test`,
        contactPhone: "+919800000002",
      },
    });
    organizationId = org.id;

    const [staff, s1, s2] = await Promise.all([
      prisma.staff.create({
        data: {
          organizationId,
          clerkUserId: `clerk_dash_staff_${suffix}`,
          name: "Dashboard Staff Member",
          email: `dash-staff-${suffix}@queueflow.test`,
          role: "STAFF",
          isActive: true,
        },
      }),
      prisma.service.create({
        data: {
          organizationId,
          name: `Dash Service A ${suffix}`,
          estimatedServiceMinutes: 12,
          isActive: true,
        },
      }),
      prisma.service.create({
        data: {
          organizationId,
          name: `Dash Service B ${suffix}`,
          estimatedServiceMinutes: 8,
          isActive: true,
        },
      }),
    ]);

    staffId = staff.id;
    service1Id = s1.id;
    service2Id = s2.id;
    createdStaffIds.push(staff.id);
    createdServiceIds.push(s1.id, s2.id);

    const [c1, c2] = await Promise.all([
      prisma.counter.create({
        data: {
          organizationId,
          name: `Dash Counter 1 ${suffix}`,
          counterNumber: baseNum + 1,
          serviceId: service1Id,
          assignedStaffId: staffId,
          averageServiceMinutes: 12,
          isActive: true,
        },
      }),
      prisma.counter.create({
        data: {
          organizationId,
          name: `Dash Counter 2 ${suffix}`,
          counterNumber: baseNum + 2,
          serviceId: service2Id,
          averageServiceMinutes: 8,
          isActive: true,
        },
      }),
    ]);

    counter1Id = c1.id;
    counter2Id = c2.id;
    createdCounterIds.push(c1.id, c2.id);

    // Seed isolated IST date range 2098-06-10 .. 2098-06-11 to test exact IST -> UTC boundaries:
    // 2098-06-10 IST starts at 2098-06-09T18:30:00.000Z and ends before 2098-06-10T18:30:00.000Z.
    const june10QueueDate = toQueueDateObject("2098-06-10");
    const june11QueueDate = toQueueDateObject("2098-06-11");
    const june09QueueDate = toQueueDateObject("2098-06-09");
    const todayQueueDate = toQueueDateObject(getIndiaQueueDateString());

    const tJune9Excluded = await prisma.token.create({
      data: {
        organizationId,
        tokenNumber: 1,
        displayToken: `C${baseNum + 1}-001`,
        customerName: "June 9 IST Customer",
        customerPhone: "9811111110",
        queueDate: june09QueueDate,
        status: "COMPLETED",
        serviceId: service1Id,
        counterId: counter1Id,
        createdAt: new Date("2098-06-09T18:29:59.000Z"),
      },
    });

    const tJune10Start = await prisma.token.create({
      data: {
        organizationId,
        tokenNumber: 1,
        displayToken: `C${baseNum + 1}-001`,
        customerName: "June 10 Start IST",
        customerPhone: "9811111111",
        queueDate: june10QueueDate,
        status: "COMPLETED",
        serviceId: service1Id,
        counterId: counter1Id,
        calledAt: new Date("2098-06-09T18:35:00.000Z"),
        completedAt: new Date("2098-06-09T18:45:00.000Z"),
        createdAt: new Date("2098-06-09T18:30:00.000Z"),
      },
    });

    const tJune10End = await prisma.token.create({
      data: {
        organizationId,
        tokenNumber: 2,
        displayToken: `C${baseNum + 1}-002`,
        customerName: "June 10 End IST",
        customerPhone: "9811111112",
        queueDate: june10QueueDate,
        status: "SKIPPED",
        serviceId: service1Id,
        counterId: counter1Id,
        calledAt: new Date("2098-06-10T18:29:59.500Z"),
        createdAt: new Date("2098-06-10T18:29:59.000Z"),
      },
    });

    const tJune11Start = await prisma.token.create({
      data: {
        organizationId,
        tokenNumber: 1,
        displayToken: `C${baseNum + 2}-001`,
        customerName: "June 11 Start IST",
        customerPhone: "9811111113",
        queueDate: june11QueueDate,
        status: "WAITING",
        serviceId: service2Id,
        counterId: counter2Id,
        createdAt: new Date("2098-06-10T18:30:00.000Z"),
      },
    });

    const tTodayCalled = await prisma.token.create({
      data: {
        organizationId,
        tokenNumber: 1,
        displayToken: `C${baseNum + 1}-001`,
        customerName: "Today Serving Customer",
        customerPhone: "9811111114",
        queueDate: todayQueueDate,
        status: "CALLED",
        serviceId: service1Id,
        counterId: counter1Id,
        calledAt: new Date(),
      },
    });

    historyTokenId = tJune10Start.id;
    todayCalledTokenId = tTodayCalled.id;
    createdTokenIds.push(
      tJune9Excluded.id,
      tJune10Start.id,
      tJune10End.id,
      tJune11Start.id,
      tTodayCalled.id
    );

    // Create ordered TokenEvents for tJune10Start
    await prisma.tokenEvent.createMany({
      data: [
        {
          tokenId: historyTokenId,
          previousStatus: null,
          newStatus: "WAITING",
          changedByStaffId: null,
          createdAt: new Date("2098-06-09T18:30:00.000Z"),
        },
        {
          tokenId: historyTokenId,
          previousStatus: "WAITING",
          newStatus: "CALLED",
          changedByStaffId: staffId,
          createdAt: new Date("2098-06-09T18:35:00.000Z"),
        },
        {
          tokenId: historyTokenId,
          previousStatus: "CALLED",
          newStatus: "COMPLETED",
          changedByStaffId: staffId,
          createdAt: new Date("2098-06-09T18:45:00.000Z"),
        },
      ],
    });
  });

  after(async () => {
    if (createdTokenIds.length > 0) {
      await prisma.token.deleteMany({ where: { id: { in: createdTokenIds } } });
    }
    if (createdCounterIds.length > 0) {
      await prisma.counter.deleteMany({ where: { id: { in: createdCounterIds } } });
    }
    if (createdServiceIds.length > 0) {
      await prisma.service.deleteMany({ where: { id: { in: createdServiceIds } } });
    }
    if (createdStaffIds.length > 0) {
      await prisma.staff.deleteMany({ where: { id: { in: createdStaffIds } } });
    }
    if (organizationId) {
      await prisma.organization.deleteMany({ where: { id: organizationId } });
    }

    await new Promise<void>((resolve) => realServer.close(() => resolve()));
    await new Promise<void>((resolve) => testServer.close(() => resolve()));
    await disconnectDatabase();
  });

  it("blocks unauthenticated requests to dashboard and token history routes", async () => {
    const expectedUnauthStatus =
      process.env.CLERK_SECRET_KEY && process.env.CLERK_PUBLISHABLE_KEY ? 401 : 503;

    const [overview, counters, recent, history] = await Promise.all([
      requestJson(realBaseUrl, "/api/dashboard/overview"),
      requestJson(realBaseUrl, "/api/dashboard/counters"),
      requestJson(realBaseUrl, "/api/dashboard/recent-tokens"),
      requestJson(realBaseUrl, `/api/tokens/${historyTokenId}/history`),
    ]);

    assert.equal(overview.status, expectedUnauthStatus);
    assert.equal(counters.status, expectedUnauthStatus);
    assert.equal(recent.status, expectedUnauthStatus);
    assert.equal(history.status, expectedUnauthStatus);
  });

  it("computes exact Asia/Kolkata UTC boundaries and rejects invalid date ranges", async () => {
    const bounds = getIndiaDateRangeUtcBounds("2026-12-13", "2026-12-13");
    assert.equal(bounds.startUtc.toISOString(), "2026-12-12T18:30:00.000Z");
    assert.equal(bounds.endExclusiveUtc.toISOString(), "2026-12-13T18:30:00.000Z");

    const badFormat = await requestJson(
      testBaseUrl,
      "/api/dashboard/overview?from=2026-02-30&to=2026-03-01"
    );
    assert.equal(badFormat.status, 400);

    const reversedRange = await requestJson(
      testBaseUrl,
      "/api/dashboard/overview?from=2098-06-12&to=2098-06-10"
    );
    assert.equal(reversedRange.status, 400);

    const reversedCounters = await requestJson(
      testBaseUrl,
      "/api/dashboard/counters?from=2098-06-12&to=2098-06-10"
    );
    assert.equal(reversedCounters.status, 400);
  });

  it("returns accurate dashboard overview counts for IST date ranges and today default", async () => {
    // 2098-06-10 only -> includes tJune10Start (COMPLETED) and tJune10End (SKIPPED), excludes June 9 & June 11
    const june10Overview = await requestJson<OverviewDto>(
      testBaseUrl,
      "/api/dashboard/overview?from=2098-06-10&to=2098-06-10"
    );
    assert.equal(june10Overview.status, 200);
    assert.equal(june10Overview.body.data?.totalTokens, 2);
    assert.equal(june10Overview.body.data?.waitingTokens, 0);
    assert.equal(june10Overview.body.data?.servingTokens, 0);
    assert.equal(june10Overview.body.data?.completedTokens, 1);
    assert.equal(june10Overview.body.data?.skippedTokens, 1);
    assert.ok((june10Overview.body.data?.activeServices ?? 0) >= 2);
    assert.ok((june10Overview.body.data?.activeCounters ?? 0) >= 2);
    assert.ok((june10Overview.body.data?.activeStaff ?? 0) >= 1);

    // 2098-06-10 .. 2098-06-11 -> adds tJune11Start (WAITING)
    const rangeOverview = await requestJson<OverviewDto>(
      testBaseUrl,
      "/api/dashboard/overview?from=2098-06-10&to=2098-06-11"
    );
    assert.equal(rangeOverview.status, 200);
    assert.equal(rangeOverview.body.data?.totalTokens, 3);
    assert.equal(rangeOverview.body.data?.waitingTokens, 1);
    assert.equal(rangeOverview.body.data?.completedTokens, 1);
    assert.equal(rangeOverview.body.data?.skippedTokens, 1);

    // Default today overview
    const todayOverview = await requestJson<OverviewDto>(testBaseUrl, "/api/dashboard/overview");
    assert.equal(todayOverview.status, 200);
    assert.equal(todayOverview.body.data?.dateRange.from, getIndiaQueueDateString());
    assert.ok((todayOverview.body.data?.servingTokens ?? 0) >= 1);
  });

  it("returns counter-wise statistics without exposing customerPhone", async () => {
    const res = await requestJson<{
      dateRange: { from: string; to: string };
      counters: CounterSnapshotDto[];
    }>(testBaseUrl, "/api/dashboard/counters?from=2098-06-10&to=2098-06-11");

    assert.equal(res.status, 200);
    const c1 = res.body.data?.counters.find((c) => c.counterId === counter1Id);
    const c2 = res.body.data?.counters.find((c) => c.counterId === counter2Id);

    assert.ok(c1);
    assert.equal(c1.assignedStaffName, "Dashboard Staff Member");
    assert.equal(c1.completedTokens, 1);
    assert.equal(c1.skippedTokens, 1);
    assert.equal(c1.waitingTokens, 0);
    assert.equal(c1.averageServiceMinutes, 12);
    assert.equal(c1.currentCalledToken?.id, todayCalledTokenId);
    assert.equal("customerPhone" in (c1.currentCalledToken ?? {}), false);

    assert.ok(c2);
    assert.equal(c2.assignedStaffName, null);
    assert.equal(c2.waitingTokens, 1);
    assert.equal(c2.completedTokens, 0);
    assert.equal(c2.skippedTokens, 0);
    assert.equal(c2.currentCalledToken, null);
  });

  it("supports paginated recent tokens with status, counterId, and serviceId filters and privacy", async () => {
    const badLimit = await requestJson(
      testBaseUrl,
      "/api/dashboard/recent-tokens?limit=51"
    );
    assert.equal(badLimit.status, 400);

    const page1 = await requestJson<RecentTokensDto>(
      testBaseUrl,
      `/api/dashboard/recent-tokens?serviceId=${service1Id}&page=1&limit=2`
    );
    assert.equal(page1.status, 200);
    assert.equal(page1.body.data?.items.length, 2);
    assert.equal(page1.body.data?.pagination.totalItems, 4);
    assert.equal(page1.body.data?.pagination.totalPages, 2);
    assert.equal("customerPhone" in (page1.body.data?.items[0] ?? {}), false);

    const page2 = await requestJson<RecentTokensDto>(
      testBaseUrl,
      `/api/dashboard/recent-tokens?serviceId=${service1Id}&page=2&limit=2`
    );
    assert.equal(page2.status, 200);
    assert.equal(page2.body.data?.items.length, 2);

    // Ordered by createdAt descending
    const firstCreated = new Date(page1.body.data!.items[0].createdAt).getTime();
    const lastCreated = new Date(page2.body.data!.items[1].createdAt).getTime();
    assert.ok(firstCreated >= lastCreated);

    // Filter by status & counterId
    const skippedOnly = await requestJson<RecentTokensDto>(
      testBaseUrl,
      `/api/dashboard/recent-tokens?counterId=${counter1Id}&status=SKIPPED`
    );
    assert.equal(skippedOnly.status, 200);
    assert.equal(skippedOnly.body.data?.items.length, 1);
    assert.equal(skippedOnly.body.data?.items[0].status, "SKIPPED");
  });

  it("returns ordered token history with staff names, excludes customerPhone, and 404s on missing tokens", async () => {
    const res = await requestJson<TokenHistoryDto>(
      testBaseUrl,
      `/api/tokens/${historyTokenId}/history`
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.data?.token.id, historyTokenId);
    assert.equal("customerPhone" in (res.body.data?.token ?? {}), false);

    const history = res.body.data?.history ?? [];
    assert.equal(history.length, 3);
    assert.deepEqual(
      history.map((e) => [e.previousStatus, e.newStatus, e.staffName]),
      [
        [null, "WAITING", null],
        ["WAITING", "CALLED", "Dashboard Staff Member"],
        ["CALLED", "COMPLETED", "Dashboard Staff Member"],
      ]
    );

    const missing = await requestJson(testBaseUrl, `/api/tokens/${MISSING_UUID}/history`);
    assert.equal(missing.status, 404);

    const invalid = await requestJson(testBaseUrl, "/api/tokens/not-a-uuid/history");
    assert.equal(invalid.status, 400);
  });
});
