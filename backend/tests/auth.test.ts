import { after, before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import app from "../src/app.js";
import { disconnectDatabase, getPrismaClient } from "../src/config/database.js";
import { authAdapter } from "../src/middleware/auth.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: { code?: string; message?: string };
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

describe("QueueFlow Milestone 6: Clerk Auth, RBAC & Counter Authorization", () => {
  const prisma = getPrismaClient();
  const createdServiceIds: string[] = [];
  const createdCounterIds: string[] = [];
  const createdStaffIds: string[] = [];
  const createdTokenIds: string[] = [];

  let server: Server;
  let baseUrl: string;

  let currentClerkUserId: string | null = null;
  let clerkConfiguredFlag = true;

  let organizationId: string;
  let adminClerkId: string;
  let staffAClerkId: string;
  let staffBClerkId: string;
  let inactiveStaffClerkId: string;
  let unregisteredClerkId: string;

  let adminStaffId: string;
  let staffAId: string;
  let staffBId: string;

  let serviceId: string;
  let counterAId: string;
  let counterBId: string;
  let inactiveCounterId: string;
  let baseCounterNumber: number;

  before(async () => {
    mock.method(authAdapter, "isConfigured", () => clerkConfiguredFlag);
    mock.method(authAdapter, "getUserId", () => currentClerkUserId);

    server = app.listen(0);
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Failed to bind test server");
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const suffix = Date.now();
    baseCounterNumber = 50000 + (suffix % 9000);

    const org = await prisma.organization.create({
      data: {
        name: `M6 Auth Org ${suffix}`,
        slug: `m6-auth-org-${suffix}`,
        businessType: "CLINIC",
        ownerName: "M6 Admin",
        businessEmail: `m6-org-${suffix}@queueflow.test`,
        contactPhone: "+919800000001",
      },
    });
    organizationId = org.id;

    adminClerkId = `clerk_m6_admin_${suffix}`;
    staffAClerkId = `clerk_m6_staff_a_${suffix}`;
    staffBClerkId = `clerk_m6_staff_b_${suffix}`;
    inactiveStaffClerkId = `clerk_m6_inactive_${suffix}`;
    unregisteredClerkId = `clerk_m6_customer_${suffix}`;

    const [adminStaff, staffA, staffB, inactiveStaff, service] = await Promise.all([
      prisma.staff.create({
        data: {
          organizationId,
          clerkUserId: adminClerkId,
          name: "M6 Admin",
          email: `m6-admin-${suffix}@queueflow.test`,
          role: "ADMIN",
          isActive: true,
        },
      }),
      prisma.staff.create({
        data: {
          organizationId,
          clerkUserId: staffAClerkId,
          name: "M6 Staff A",
          email: `m6-staff-a-${suffix}@queueflow.test`,
          role: "STAFF",
          isActive: true,
        },
      }),
      prisma.staff.create({
        data: {
          organizationId,
          clerkUserId: staffBClerkId,
          name: "M6 Staff B",
          email: `m6-staff-b-${suffix}@queueflow.test`,
          role: "STAFF",
          isActive: true,
        },
      }),
      prisma.staff.create({
        data: {
          organizationId,
          clerkUserId: inactiveStaffClerkId,
          name: "M6 Inactive Staff",
          email: `m6-inactive-${suffix}@queueflow.test`,
          role: "STAFF",
          isActive: false,
        },
      }),
      prisma.service.create({
        data: {
          organizationId,
          name: `M6 Auth Service ${suffix}`,
          estimatedServiceMinutes: 10,
          isActive: true,
        },
      }),
    ]);

    adminStaffId = adminStaff.id;
    staffAId = staffA.id;
    staffBId = staffB.id;
    serviceId = service.id;

    createdStaffIds.push(adminStaff.id, staffA.id, staffB.id, inactiveStaff.id);
    createdServiceIds.push(service.id);

    const [counterA, counterB, inactiveCounter] = await Promise.all([
      prisma.counter.create({
        data: {
          organizationId,
          name: "M6 Counter A",
          counterNumber: baseCounterNumber + 1,
          serviceId,
          assignedStaffId: staffAId,
          averageServiceMinutes: 10,
          isActive: true,
        },
      }),
      prisma.counter.create({
        data: {
          organizationId,
          name: "M6 Counter B",
          counterNumber: baseCounterNumber + 2,
          serviceId,
          assignedStaffId: staffBId,
          averageServiceMinutes: 10,
          isActive: true,
        },
      }),
      prisma.counter.create({
        data: {
          organizationId,
          name: "M6 Inactive Counter",
          counterNumber: baseCounterNumber + 3,
          serviceId,
          assignedStaffId: staffAId,
          averageServiceMinutes: 10,
          isActive: false,
        },
      }),
    ]);

    counterAId = counterA.id;
    counterBId = counterB.id;
    inactiveCounterId = inactiveCounter.id;
    createdCounterIds.push(counterA.id, counterB.id, inactiveCounter.id);
  });

  after(async () => {
    mock.restoreAll();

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

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
  });

  it("enforces 503 when Clerk is unconfigured, 401 when unauthenticated, and 403 for unregistered or inactive staff", async () => {
    // Missing Clerk configuration -> 503
    clerkConfiguredFlag = false;
    currentClerkUserId = null;
    const unconfigured = await requestJson(baseUrl, "/api/dashboard/overview");
    assert.equal(unconfigured.status, 503);
    assert.equal(unconfigured.body.error?.code, "AUTH_NOT_CONFIGURED");

    // Unauthenticated request -> 401
    clerkConfiguredFlag = true;
    currentClerkUserId = null;
    const unauthAdmin = await requestJson(baseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "Unauthorized", estimatedServiceMinutes: 5 }),
    });
    assert.equal(unauthAdmin.status, 401);

    const unauthDash = await requestJson(baseUrl, "/api/dashboard/overview");
    assert.equal(unauthDash.status, 401);

    // Authenticated Clerk user without Staff record -> 403 STAFF_NOT_REGISTERED
    currentClerkUserId = unregisteredClerkId;
    const customerToAdmin = await requestJson(baseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "Blocked", estimatedServiceMinutes: 5, role: "ADMIN" }),
    });
    assert.equal(customerToAdmin.status, 403);
    assert.equal(customerToAdmin.body.error?.code, "STAFF_NOT_REGISTERED");

    const customerToStaffProvision = await requestJson(baseUrl, "/api/staff", {
      method: "POST",
      body: JSON.stringify({
        clerkUserId: unregisteredClerkId,
        name: "Self Promoted",
        email: "self@queueflow.test",
        role: "ADMIN",
      }),
    });
    assert.equal(customerToStaffProvision.status, 403);

    const customerToDash = await requestJson(baseUrl, "/api/dashboard/overview");
    assert.equal(customerToDash.status, 403);

    // Inactive Staff -> 403 STAFF_INACTIVE
    currentClerkUserId = inactiveStaffClerkId;
    const inactiveToQueue = await requestJson(baseUrl, `/api/counters/${counterAId}/call-next`, {
      method: "POST",
    });
    assert.equal(inactiveToQueue.status, 403);
    assert.equal(inactiveToQueue.body.error?.code, "STAFF_INACTIVE");

    const inactiveToDash = await requestJson(baseUrl, "/api/dashboard/counters");
    assert.equal(inactiveToDash.status, 403);
    assert.equal(inactiveToDash.body.error?.code, "STAFF_INACTIVE");
  });

  it("enforces ADMIN vs STAFF role permissions across service, counter, dashboard, and staff routes", async () => {
    // STAFF cannot access ADMIN-only service/counter/staff mutation endpoints
    currentClerkUserId = staffAClerkId;

    const staffCreateSvc = await requestJson(baseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "Blocked By Role", estimatedServiceMinutes: 10 }),
    });
    assert.equal(staffCreateSvc.status, 403);
    assert.equal(staffCreateSvc.body.error?.code, "FORBIDDEN");

    const staffCreateCounter = await requestJson(baseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Blocked Counter",
        counterNumber: baseCounterNumber + 50,
        serviceId,
      }),
    });
    assert.equal(staffCreateCounter.status, 403);

    const staffAssign = await requestJson(baseUrl, `/api/counters/${counterAId}/assign-staff`, {
      method: "PATCH",
      body: JSON.stringify({ assignedStaffId: staffBId }),
    });
    assert.equal(staffAssign.status, 403);

    const staffCreateStaff = await requestJson(baseUrl, "/api/staff", {
      method: "POST",
      body: JSON.stringify({
        clerkUserId: `clerk_attempt_${Date.now()}`,
        name: "Attempt",
        email: "attempt@queueflow.test",
        role: "ADMIN",
      }),
    });
    assert.equal(staffCreateStaff.status, 403);

    // STAFF CAN access own profile and dashboard endpoints
    const staffMe = await requestJson<{ id: string; role: string }>(baseUrl, "/api/staff/me");
    assert.equal(staffMe.status, 200);
    assert.equal(staffMe.body.data?.id, staffAId);
    assert.equal(staffMe.body.data?.role, "STAFF");

    const [staffOverview, staffCounters, staffRecent] = await Promise.all([
      requestJson(baseUrl, "/api/dashboard/overview"),
      requestJson(baseUrl, "/api/dashboard/counters"),
      requestJson(baseUrl, "/api/dashboard/recent-tokens"),
    ]);
    assert.equal(staffOverview.status, 200);
    assert.equal(staffCounters.status, 200);
    assert.equal(staffRecent.status, 200);

    // ADMIN CAN create service, counter, and provision/update staff
    currentClerkUserId = adminClerkId;

    const adminCreateSvc = await requestJson<{ id: string }>(baseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "Admin Created Service", estimatedServiceMinutes: 7 }),
    });
    assert.equal(adminCreateSvc.status, 201);
    createdServiceIds.push(adminCreateSvc.body.data!.id);

    const adminCreateCounter = await requestJson<{ id: string }>(baseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Admin Created Counter",
        counterNumber: baseCounterNumber + 60,
        serviceId: adminCreateSvc.body.data!.id,
      }),
    });
    assert.equal(adminCreateCounter.status, 201);
    createdCounterIds.push(adminCreateCounter.body.data!.id);

    const newClerkId = `clerk_provisioned_${Date.now()}`;
    const provisioned = await requestJson<{ id: string; role: string }>(baseUrl, "/api/staff", {
      method: "POST",
      body: JSON.stringify({
        clerkUserId: newClerkId,
        name: "Provisioned Staff",
        email: `prov-${Date.now()}@queueflow.test`,
        role: "STAFF",
      }),
    });
    assert.equal(provisioned.status, 201);
    createdStaffIds.push(provisioned.body.data!.id);

    // Prevent admin self-deactivation/demotion
    const selfDemote = await requestJson(baseUrl, `/api/staff/${adminStaffId}`, {
      method: "PATCH",
      body: JSON.stringify({ role: "STAFF" }),
    });
    assert.equal(selfDemote.status, 400);
  });

  it("enforces counter assignment isolation for STAFF while allowing ADMIN on any active counter", async () => {
    // Public customer books token on Counter A and Counter B without any login
    currentClerkUserId = null;

    const bookA = await requestJson<{ id: string }>(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Customer A",
        customerPhone: "9876500001",
        serviceId,
        counterId: counterAId,
      }),
    });
    const bookB1 = await requestJson<{ id: string }>(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Customer B1",
        customerPhone: "9876500002",
        serviceId,
        counterId: counterBId,
      }),
    });
    const bookB2 = await requestJson<{ id: string }>(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        customerName: "Customer B2",
        customerPhone: "9876500003",
        serviceId,
        counterId: counterBId,
      }),
    });
    assert.equal(bookA.status, 201);
    assert.equal(bookB1.status, 201);
    assert.equal(bookB2.status, 201);
    const tokenAId = bookA.body.data!.id;
    const tokenB1Id = bookB1.body.data!.id;
    const tokenB2Id = bookB2.body.data!.id;
    createdTokenIds.push(tokenAId, tokenB1Id, tokenB2Id);

    // Public GET endpoints stay accessible and hide customerPhone + internal staff info
    const publicTrack = await requestJson<Record<string, unknown>>(
      baseUrl,
      `/api/tokens/${tokenAId}`
    );
    assert.equal(publicTrack.status, 200);
    assert.equal("customerPhone" in (publicTrack.body.data ?? {}), false);

    const publicCounters = await requestJson<
      Array<{ assignedStaff: Record<string, unknown> | null }>
    >(baseUrl, "/api/counters");
    assert.equal(publicCounters.status, 200);
    const sampleCounter = publicCounters.body.data?.find((c) => c.assignedStaff !== null);
    assert.ok(sampleCounter?.assignedStaff);
    assert.equal("email" in sampleCounter.assignedStaff, false);
    assert.equal("role" in sampleCounter.assignedStaff, false);

    // Staff A CAN call-next on Counter A
    currentClerkUserId = staffAClerkId;
    const callA = await requestJson(baseUrl, `/api/counters/${counterAId}/call-next`, {
      method: "POST",
    });
    assert.equal(callA.status, 200);

    // Staff A CANNOT call-next on Counter B -> 403 COUNTER_ACCESS_DENIED
    const callBByA = await requestJson(baseUrl, `/api/counters/${counterBId}/call-next`, {
      method: "POST",
    });
    assert.equal(callBByA.status, 403);
    assert.equal(callBByA.body.error?.code, "COUNTER_ACCESS_DENIED");

    // Staff A CANNOT operate an inactive counter even though assignedStaffId === staffAId
    const callInactive = await requestJson(
      baseUrl,
      `/api/counters/${inactiveCounterId}/call-next`,
      { method: "POST" }
    );
    assert.equal(callInactive.status, 400);
    assert.equal(callInactive.body.error?.code, "COUNTER_INACTIVE");

    // Staff B calls next on Counter B
    currentClerkUserId = staffBClerkId;
    const callB = await requestJson(baseUrl, `/api/counters/${counterBId}/call-next`, {
      method: "POST",
    });
    assert.equal(callB.status, 200);

    // Staff B CANNOT complete or skip Token A (Counter A) -> 403 COUNTER_ACCESS_DENIED
    const completeAByB = await requestJson(baseUrl, `/api/tokens/${tokenAId}/complete`, {
      method: "POST",
    });
    assert.equal(completeAByB.status, 403);
    assert.equal(completeAByB.body.error?.code, "COUNTER_ACCESS_DENIED");

    const skipAByB = await requestJson(baseUrl, `/api/tokens/${tokenAId}/skip`, {
      method: "POST",
    });
    assert.equal(skipAByB.status, 403);
    assert.equal(skipAByB.body.error?.code, "COUNTER_ACCESS_DENIED");

    // Staff A CAN complete Token A, and view token history
    currentClerkUserId = staffAClerkId;
    const completeA = await requestJson(baseUrl, `/api/tokens/${tokenAId}/complete`, {
      method: "POST",
    });
    assert.equal(completeA.status, 200);

    const historyA = await requestJson<{ history: unknown[] }>(
      baseUrl,
      `/api/tokens/${tokenAId}/history`
    );
    assert.equal(historyA.status, 200);
    assert.equal(historyA.body.data?.history.length, 3);

    // ADMIN CAN skip Token B1 on Counter B and call-next Token B2 on Counter B, even though assigned to Staff B
    currentClerkUserId = adminClerkId;
    const skipB1ByAdmin = await requestJson(baseUrl, `/api/tokens/${tokenB1Id}/skip`, {
      method: "POST",
    });
    assert.equal(skipB1ByAdmin.status, 200);

    const callB2ByAdmin = await requestJson(baseUrl, `/api/counters/${counterBId}/call-next`, {
      method: "POST",
    });
    assert.equal(callB2ByAdmin.status, 200);

    // Inactive counter cannot be operated by ADMIN either
    const adminInactive = await requestJson(
      baseUrl,
      `/api/counters/${inactiveCounterId}/call-next`,
      { method: "POST" }
    );
    assert.equal(adminInactive.status, 400);
    assert.equal(adminInactive.body.error?.code, "COUNTER_INACTIVE");

    // Unknown token returns 404 even for ADMIN
    const missingToken = await requestJson(baseUrl, `/api/tokens/${MISSING_UUID}/complete`, {
      method: "POST",
    });
    assert.equal(missingToken.status, 404);
  });
});
