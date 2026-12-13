import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import express from "express";
import app from "../src/app.js";
import { disconnectDatabase, getPrismaClient } from "../src/config/database.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { notFoundHandler } from "../src/middleware/notFound.js";
import { validateRequest } from "../src/middleware/validate.js";
import { callNextTokenController, getCounterQueueController } from "../src/controllers/queue.controller.js";
import {
  completeTokenController,
  createTokenController,
  getTokenByIdController,
  skipTokenController,
} from "../src/controllers/token.controller.js";
import type { AuthenticatedStaff } from "../src/middleware/auth.js";
import * as queueService from "../src/services/queue.service.js";
import { getIndiaQueueDateString } from "../src/utils/queueDate.js";
import { counterIdQueueParamSchema } from "../src/validators/queue.validator.js";
import { createTokenSchema, tokenIdParamSchema } from "../src/validators/token.validator.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
}

interface TokenDto {
  id: string;
  tokenNumber: number;
  displayToken: string;
  customerName: string;
  status: string;
  queueDate: string;
  calledAt: string | null;
  completedAt: string | null;
  queuePosition?: number | null;
  estimatedWaitMinutes?: number | null;
}

interface QueueDto {
  queueDate: string;
  counter: {
    id: string;
    name: string;
    counterNumber: number;
    averageServiceMinutes: number;
    isActive: boolean;
  };
  calledToken: TokenDto | null;
  totalWaiting: number;
  waitingTokens: TokenDto[];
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

function buildAuthenticatedTestApp(getActor: () => AuthenticatedStaff) {
  const testApp = express();
  testApp.use(express.json());
  testApp.use((req, _res, next) => {
    req.staff = getActor();
    next();
  });

  testApp.post(
    "/api/tokens",
    validateRequest({ body: createTokenSchema }),
    createTokenController
  );
  testApp.get(
    "/api/tokens/:id",
    validateRequest({ params: tokenIdParamSchema }),
    getTokenByIdController
  );
  testApp.post(
    "/api/tokens/:id/complete",
    validateRequest({ params: tokenIdParamSchema }),
    completeTokenController
  );
  testApp.post(
    "/api/tokens/:id/skip",
    validateRequest({ params: tokenIdParamSchema }),
    skipTokenController
  );
  testApp.post(
    "/api/counters/:counterId/call-next",
    validateRequest({ params: counterIdQueueParamSchema }),
    callNextTokenController
  );
  testApp.get(
    "/api/queue/:counterId",
    validateRequest({ params: counterIdQueueParamSchema }),
    getCounterQueueController
  );

  testApp.use(notFoundHandler);
  testApp.use(errorHandler);
  return testApp;
}

describe("QueueFlow Milestone 4: Queue Engine", () => {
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
  let serviceId: string;
  let counter1Id: string;
  let counter2Id: string;
  let staffId: string;
  let staffActor: AuthenticatedStaff;
  let adminActor: AuthenticatedStaff;

  before(async () => {
    realServer = app.listen(0);
    const realAddr = realServer.address();
    if (!realAddr || typeof realAddr === "string") {
      throw new Error("Failed to bind real test server");
    }
    realBaseUrl = `http://127.0.0.1:${realAddr.port}`;

    const authedApp = buildAuthenticatedTestApp(() => adminActor);
    testServer = authedApp.listen(0);
    const testAddr = testServer.address();
    if (!testAddr || typeof testAddr === "string") {
      throw new Error("Failed to bind authed test server");
    }
    testBaseUrl = `http://127.0.0.1:${testAddr.port}`;

    const suffix = Date.now();
    const baseNum = 70000 + (suffix % 9000);
    const staffClerkUserId = `clerk_queue_staff_${suffix}`;

    const org = await prisma.organization.create({
      data: {
        name: `Queue Org ${suffix}`,
        slug: `queue-org-${suffix}`,
        businessType: "CLINIC",
        ownerName: "Queue Admin",
        businessEmail: `queue-org-${suffix}@queueflow.test`,
        contactPhone: "+919800000003",
      },
    });
    organizationId = org.id;

    const [staff, adminStaff, service] = await Promise.all([
      prisma.staff.create({
        data: {
          organizationId,
          clerkUserId: staffClerkUserId,
          name: "Queue Engine Staff",
          email: `queue-staff-${suffix}@queueflow.test`,
          role: "STAFF",
          isActive: true,
        },
      }),
      prisma.staff.create({
        data: {
          organizationId,
          clerkUserId: `clerk_queue_admin_${suffix}`,
          name: "Queue Engine Admin",
          email: `queue-admin-${suffix}@queueflow.test`,
          role: "ADMIN",
          isActive: true,
        },
      }),
      prisma.service.create({
        data: {
          organizationId,
          name: `Queue Engine Service ${suffix}`,
          estimatedServiceMinutes: 10,
          isActive: true,
        },
      }),
    ]);

    const orgInfo = {
      id: org.id,
      name: org.name,
      slug: org.slug,
      businessType: org.businessType,
      isActive: org.isActive,
    };

    staffId = staff.id;
    staffActor = {
      id: staff.id,
      organizationId: staff.organizationId,
      clerkUserId: staff.clerkUserId,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      isActive: staff.isActive,
      organization: orgInfo,
    };
    adminActor = {
      id: adminStaff.id,
      organizationId: adminStaff.organizationId,
      clerkUserId: adminStaff.clerkUserId,
      name: adminStaff.name,
      email: adminStaff.email,
      role: adminStaff.role,
      isActive: adminStaff.isActive,
      organization: orgInfo,
    };
    serviceId = service.id;
    createdStaffIds.push(staff.id, adminStaff.id);
    createdServiceIds.push(service.id);

    const [c1, c2] = await Promise.all([
      prisma.counter.create({
        data: {
          organizationId,
          name: "Queue Counter 1",
          counterNumber: baseNum + 1,
          serviceId,
          assignedStaffId: staffId,
          averageServiceMinutes: 10,
          isActive: true,
        },
      }),
      prisma.counter.create({
        data: {
          organizationId,
          name: "Queue Counter 2",
          counterNumber: baseNum + 2,
          serviceId,
          averageServiceMinutes: 10,
          isActive: true,
        },
      }),
    ]);

    counter1Id = c1.id;
    counter2Id = c2.id;
    createdCounterIds.push(c1.id, c2.id);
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

  it("protects queue action routes while keeping public queue GET open", async () => {
    const expectedUnauthStatus =
      process.env.CLERK_SECRET_KEY && process.env.CLERK_PUBLISHABLE_KEY ? 401 : 503;

    const publicQueue = await requestJson<QueueDto>(realBaseUrl, `/api/queue/${counter1Id}`);
    assert.equal(publicQueue.status, 200);
    assert.equal(publicQueue.body.success, true);

    const unauthCallNext = await requestJson(realBaseUrl, `/api/counters/${counter1Id}/call-next`, {
      method: "POST",
    });
    assert.equal(unauthCallNext.status, expectedUnauthStatus);

    const unauthComplete = await requestJson(realBaseUrl, `/api/tokens/${MISSING_UUID}/complete`, {
      method: "POST",
    });
    assert.equal(unauthComplete.status, expectedUnauthStatus);

    const unauthSkip = await requestJson(realBaseUrl, `/api/tokens/${MISSING_UUID}/skip`, {
      method: "POST",
    });
    assert.equal(unauthSkip.status, expectedUnauthStatus);
  });

  it("returns 404 on Call Next when queue is empty", async () => {
    const emptyRes = await requestJson(testBaseUrl, `/api/counters/${counter1Id}/call-next`, {
      method: "POST",
    });
    assert.equal(emptyRes.status, 404);
    assert.equal(emptyRes.body.success, false);
  });

  it("enforces FIFO calling, status transitions, TokenEvents, public queue privacy, and ETA tracking", async () => {
    const t1Res = await requestJson<TokenDto>(testBaseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Alice First",
        customerPhone: "9876543210",
        serviceId,
        counterId: counter1Id,
      }),
    });
    const t2Res = await requestJson<TokenDto>(testBaseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Bob Second",
        customerPhone: "9876543211",
        serviceId,
        counterId: counter1Id,
      }),
    });
    const t3Res = await requestJson<TokenDto>(testBaseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Charlie Third",
        customerPhone: "9876543212",
        serviceId,
        counterId: counter1Id,
      }),
    });

    assert.equal(t1Res.status, 201);
    assert.equal(t2Res.status, 201);
    assert.equal(t3Res.status, 201);
    const t1Id = t1Res.body.data!.id;
    const t2Id = t2Res.body.data!.id;
    const t3Id = t3Res.body.data!.id;
    createdTokenIds.push(t1Id, t2Id, t3Id);

    // Before anyone is called: t1 is position 1 (0 wait), t2 is position 2 (10 min wait)
    const t1TrackBefore = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t1Id}`);
    assert.equal(t1TrackBefore.body.data?.queuePosition, 1);
    assert.equal(t1TrackBefore.body.data?.estimatedWaitMinutes, 0);

    const t2TrackBefore = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t2Id}`);
    assert.equal(t2TrackBefore.body.data?.queuePosition, 2);
    assert.equal(t2TrackBefore.body.data?.estimatedWaitMinutes, 10);

    // Reject completing a WAITING token
    const completeWaiting = await requestJson(testBaseUrl, `/api/tokens/${t1Id}/complete`, {
      method: "POST",
    });
    assert.equal(completeWaiting.status, 409);

    // Call Next with mapped staff actor -> picks oldest WAITING token (t1)
    const called1 = await queueService.callNextToken(counter1Id, staffActor);
    assert.equal(called1.id, t1Id);
    assert.equal(called1.status, "CALLED");
    assert.ok(called1.calledAt);

    // Second Call Next rejected with 409 while t1 is CALLED
    const secondCall = await requestJson(testBaseUrl, `/api/counters/${counter1Id}/call-next`, {
      method: "POST",
    });
    assert.equal(secondCall.status, 409);

    // Check tracking while t1 is CALLED: t1 -> pos 0 / wait 0; t2 -> pos 1; t3 -> pos 2
    const t1TrackCalled = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t1Id}`);
    assert.equal(t1TrackCalled.body.data?.queuePosition, 0);
    assert.equal(t1TrackCalled.body.data?.estimatedWaitMinutes, 0);

    const t2TrackWaiting = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t2Id}`);
    assert.equal(t2TrackWaiting.body.data?.queuePosition, 1);
    assert.ok((t2TrackWaiting.body.data?.estimatedWaitMinutes ?? -1) > 0);
    assert.ok((t2TrackWaiting.body.data?.estimatedWaitMinutes ?? 99) <= 10);

    const t3TrackWaiting = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t3Id}`);
    assert.equal(t3TrackWaiting.body.data?.queuePosition, 2);
    assert.equal(
      t3TrackWaiting.body.data?.estimatedWaitMinutes,
      (t2TrackWaiting.body.data?.estimatedWaitMinutes ?? 0) + 10
    );

    // Public queue check: excludes customerPhone, shows calledToken and 2 waitingTokens in order
    const queueRes = await requestJson<QueueDto>(testBaseUrl, `/api/queue/${counter1Id}`);
    assert.equal(queueRes.status, 200);
    assert.equal(queueRes.body.data?.queueDate, getIndiaQueueDateString());
    assert.equal(queueRes.body.data?.calledToken?.id, t1Id);
    assert.equal(queueRes.body.data?.totalWaiting, 2);
    assert.deepEqual(
      queueRes.body.data?.waitingTokens.map((t) => t.id),
      [t2Id, t3Id]
    );
    assert.equal("customerPhone" in (queueRes.body.data?.calledToken ?? {}), false);
    assert.equal("customerPhone" in (queueRes.body.data?.waitingTokens[0] ?? {}), false);

    // Complete t1 -> COMPLETED, does NOT auto-call t2
    const completeT1 = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t1Id}/complete`, {
      method: "POST",
    });
    assert.equal(completeT1.status, 200);
    assert.equal(completeT1.body.data?.status, "COMPLETED");
    assert.ok(completeT1.body.data?.completedAt);

    // Reject skipping a COMPLETED token
    const skipCompleted = await requestJson(testBaseUrl, `/api/tokens/${t1Id}/skip`, {
      method: "POST",
    });
    assert.equal(skipCompleted.status, 409);

    // COMPLETED token returns null for position & estimated wait
    const t1TrackDone = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t1Id}`);
    assert.equal(t1TrackDone.body.data?.queuePosition, null);
    assert.equal(t1TrackDone.body.data?.estimatedWaitMinutes, null);

    // Verify t2 was NOT auto-called
    const queueAfterComplete = await requestJson<QueueDto>(
      testBaseUrl,
      `/api/queue/${counter1Id}`
    );
    assert.equal(queueAfterComplete.body.data?.calledToken, null);
    assert.equal(queueAfterComplete.body.data?.totalWaiting, 2);

    // Call Next -> picks t2, then Skip t2 -> preserves calledAt, leaves completedAt null
    const callT2 = await requestJson<TokenDto>(testBaseUrl, `/api/counters/${counter1Id}/call-next`, {
      method: "POST",
    });
    assert.equal(callT2.status, 200);
    assert.equal(callT2.body.data?.id, t2Id);

    const skipT2 = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t2Id}/skip`, {
      method: "POST",
    });
    assert.equal(skipT2.status, 200);
    assert.equal(skipT2.body.data?.status, "SKIPPED");
    assert.ok(skipT2.body.data?.calledAt);
    assert.equal(skipT2.body.data?.completedAt, null);

    // SKIPPED token returns null for position & estimated wait
    const t2TrackSkipped = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${t2Id}`);
    assert.equal(t2TrackSkipped.body.data?.queuePosition, null);
    assert.equal(t2TrackSkipped.body.data?.estimatedWaitMinutes, null);

    // Verify TokenEvents for t1 (WAITING -> CALLED -> COMPLETED) and t2 (WAITING -> CALLED -> SKIPPED)
    const [t1Events, t2Events] = await Promise.all([
      prisma.tokenEvent.findMany({
        where: { tokenId: t1Id },
        orderBy: { createdAt: "asc" },
      }),
      prisma.tokenEvent.findMany({
        where: { tokenId: t2Id },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    assert.equal(t1Events.length, 3);
    assert.deepEqual(
      t1Events.map((e) => [e.previousStatus, e.newStatus]),
      [
        [null, "WAITING"],
        ["WAITING", "CALLED"],
        ["CALLED", "COMPLETED"],
      ]
    );
    assert.equal(t1Events[1].changedByStaffId, staffId);

    assert.equal(t2Events.length, 3);
    assert.deepEqual(
      t2Events.map((e) => [e.previousStatus, e.newStatus]),
      [
        [null, "WAITING"],
        ["WAITING", "CALLED"],
        ["CALLED", "SKIPPED"],
      ]
    );
  });

  it("prevents concurrent Call Next requests from calling two tokens and prevents simultaneous complete/skip", async () => {
    // Create 3 waiting tokens on counter2
    const booked = await Promise.all([
      requestJson<TokenDto>(testBaseUrl, "/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          customerName: "Race User 1",
          customerPhone: "9800000001",
          serviceId,
          counterId: counter2Id,
        }),
      }),
      requestJson<TokenDto>(testBaseUrl, "/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          customerName: "Race User 2",
          customerPhone: "9800000002",
          serviceId,
          counterId: counter2Id,
        }),
      }),
      requestJson<TokenDto>(testBaseUrl, "/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          customerName: "Race User 3",
          customerPhone: "9800000003",
          serviceId,
          counterId: counter2Id,
        }),
      }),
    ]);

    for (const r of booked) {
      assert.equal(r.status, 201);
      createdTokenIds.push(r.body.data!.id);
    }

    // 5 concurrent Call Next requests to counter2 -> only 1 may succeed (200), others must be 409
    const concurrentCalls = await Promise.all(
      Array.from({ length: 5 }, () =>
        requestJson<TokenDto>(testBaseUrl, `/api/counters/${counter2Id}/call-next`, {
          method: "POST",
        })
      )
    );

    const succeededCalls = concurrentCalls.filter((r) => r.status === 200);
    const conflictCalls = concurrentCalls.filter((r) => r.status === 409);
    assert.equal(succeededCalls.length, 1);
    assert.equal(conflictCalls.length, 4);

    const calledTokenId = succeededCalls[0].body.data!.id;

    // Verify DB has only 1 CALLED token for counter2
    const calledInDb = await prisma.token.count({
      where: {
        counterId: counter2Id,
        status: "CALLED",
      },
    });
    assert.equal(calledInDb, 1);

    // Concurrent complete + skip on the same CALLED token -> exactly one 200, one 409
    const [completeRes, skipRes] = await Promise.all([
      requestJson<TokenDto>(testBaseUrl, `/api/tokens/${calledTokenId}/complete`, {
        method: "POST",
      }),
      requestJson<TokenDto>(testBaseUrl, `/api/tokens/${calledTokenId}/skip`, {
        method: "POST",
      }),
    ]);

    const statuses = [completeRes.status, skipRes.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const finalToken = await prisma.token.findUniqueOrThrow({
      where: { id: calledTokenId },
      select: { status: true, completedAt: true },
    });
    assert.ok(finalToken.status === "COMPLETED" || finalToken.status === "SKIPPED");

    const finalEvents = await prisma.tokenEvent.findMany({
      where: { tokenId: calledTokenId },
      orderBy: { createdAt: "asc" },
    });
    assert.equal(finalEvents.length, 3);
    assert.equal(finalEvents[2].newStatus, finalToken.status);
  });

  it("recalculates queue positions and ETAs automatically on customer cancel and staff WAITING skip, enforces ownership and terminal rules, and serializes concurrent cancel/skip", async () => {
    if (createdTokenIds.length > 0) {
      await prisma.token.updateMany({
        where: { id: { in: createdTokenIds }, status: { in: ["WAITING", "CALLED"] } },
        data: { status: "COMPLETED" },
      });
    }

    const book = (name: string, phone: string, targetCounterId: string) =>
      requestJson<TokenDto>(testBaseUrl, "/api/tokens", {
        method: "POST",
        body: JSON.stringify({
          customerName: name,
          customerPhone: phone,
          serviceId,
          counterId: targetCounterId,
        }),
      });

    const aRes = await book("Queue A", "9811111111", counter1Id);
    const bRes = await book("Queue B", "9822222222", counter1Id);
    const cRes = await book("Queue C", "9833333333", counter1Id);
    const dRes = await book("Queue D", "9844444444", counter1Id);
    const otherCounterRes = await book("Other Counter", "9855555555", counter2Id);

    for (const r of [aRes, bRes, cRes, dRes, otherCounterRes]) {
      assert.equal(r.status, 201);
      createdTokenIds.push(r.body.data!.id);
    }

    const aId = aRes.body.data!.id;
    const bId = bRes.body.data!.id;
    const cId = cRes.body.data!.id;
    const dId = dRes.body.data!.id;
    const otherId = otherCounterRes.body.data!.id;

    // Unauthorized customer cancel with wrong mobile number rejected (403)
    const wrongPhoneCancel = await requestJson(realBaseUrl, `/api/tokens/${bId}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "9899999999" }),
    });
    assert.equal(wrongPhoneCancel.status, 403);

    // Customer cancels WAITING token B with matching mobile (+91 format accepted)
    const cancelB = await requestJson<TokenDto>(realBaseUrl, `/api/tokens/${bId}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "+919822222222" }),
    });
    assert.equal(cancelB.status, 200);
    assert.equal(cancelB.body.data?.status, "CANCELLED");
    assert.equal(cancelB.body.data?.queuePosition, null);
    assert.equal(cancelB.body.data?.estimatedWaitMinutes, null);

    // Cancelled token B disappears from queue; C and D move up with recalculated ETAs
    const qAfterCancel = await requestJson<QueueDto>(realBaseUrl, `/api/queue/${counter1Id}`);
    assert.equal(qAfterCancel.status, 200);
    assert.equal(qAfterCancel.body.data?.waitingTokens.some((t) => t.id === bId), false);

    const [cTrack1, dTrack1] = await Promise.all([
      requestJson<TokenDto>(realBaseUrl, `/api/tokens/${cId}`),
      requestJson<TokenDto>(realBaseUrl, `/api/tokens/${dId}`),
    ]);
    assert.equal(cTrack1.body.data?.queuePosition, 2);
    assert.equal(cTrack1.body.data?.estimatedWaitMinutes, 10);
    assert.equal(dTrack1.body.data?.queuePosition, 3);
    assert.equal(dTrack1.body.data?.estimatedWaitMinutes, 20);

    // Already cancelled token cannot be cancelled again (409)
    const repeatCancelB = await requestJson(realBaseUrl, `/api/tokens/${bId}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "9822222222" }),
    });
    assert.equal(repeatCancelB.status, 409);

    // Staff skips WAITING token A directly -> SKIPPED, remaining tokens C and D shift again
    const skipWaitingA = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${aId}/skip`, {
      method: "POST",
    });
    assert.equal(skipWaitingA.status, 200);
    assert.equal(skipWaitingA.body.data?.status, "SKIPPED");

    const [cTrack2, dTrack2, otherTrack] = await Promise.all([
      requestJson<TokenDto>(realBaseUrl, `/api/tokens/${cId}`),
      requestJson<TokenDto>(realBaseUrl, `/api/tokens/${dId}`),
      requestJson<TokenDto>(realBaseUrl, `/api/tokens/${otherId}`),
    ]);
    assert.equal(cTrack2.body.data?.queuePosition, 1);
    assert.equal(cTrack2.body.data?.estimatedWaitMinutes, 0);
    assert.equal(dTrack2.body.data?.queuePosition, 2);
    assert.equal(dTrack2.body.data?.estimatedWaitMinutes, 10);
    assert.equal(otherTrack.body.data?.status, "WAITING");

    // Concurrent cancel + skip on WAITING token C -> exactly one 200, one 409
    const [concCancelC, concSkipC] = await Promise.all([
      requestJson<TokenDto>(realBaseUrl, `/api/tokens/${cId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ customerPhone: "9833333333" }),
      }),
      requestJson<TokenDto>(testBaseUrl, `/api/tokens/${cId}/skip`, {
        method: "POST",
      }),
    ]);
    assert.deepEqual([concCancelC.status, concSkipC.status].sort((a, b) => a - b), [200, 409]);

    // Token history records WAITING -> CANCELLED for B
    const bHistory = await prisma.tokenEvent.findMany({
      where: { tokenId: bId },
      orderBy: { createdAt: "asc" },
    });
    assert.deepEqual(
      bHistory.map((e) => [e.previousStatus, e.newStatus]),
      [
        [null, "WAITING"],
        ["WAITING", "CANCELLED"],
      ]
    );

    // Complete D after calling -> rejecting cancellation on COMPLETED token (409)
    const callD = await requestJson<TokenDto>(testBaseUrl, `/api/counters/${counter1Id}/call-next`, {
      method: "POST",
    });
    assert.equal(callD.status, 200);
    const completeD = await requestJson<TokenDto>(testBaseUrl, `/api/tokens/${dId}/complete`, {
      method: "POST",
    });
    assert.equal(completeD.status, 200);
    const cancelCompletedD = await requestJson(realBaseUrl, `/api/tokens/${dId}/cancel`, {
      method: "POST",
      body: JSON.stringify({ customerPhone: "9844444444" }),
    });
    assert.equal(cancelCompletedD.status, 409);
  });
});
