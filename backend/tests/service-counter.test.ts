import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import express from "express";
import app from "../src/app.js";
import { disconnectDatabase, getPrismaClient } from "../src/config/database.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { notFoundHandler } from "../src/middleware/notFound.js";
import { validateRequest } from "../src/middleware/validate.js";
import {
  createServiceController,
  getServiceByIdController,
  listServiceCountersController,
  listServicesController,
  updateServiceController,
  updateServiceStatusController,
} from "../src/controllers/service.controller.js";
import {
  assignCounterStaffController,
  createCounterController,
  getCounterByIdController,
  listCountersController,
  updateCounterController,
  updateCounterStatusController,
} from "../src/controllers/counter.controller.js";
import {
  createServiceSchema,
  serviceIdParamSchema,
  updateServiceSchema,
  updateServiceStatusSchema,
} from "../src/validators/service.validator.js";
import {
  assignStaffSchema,
  counterIdParamSchema,
  createCounterSchema,
  serviceIdForCountersParamSchema,
  updateCounterSchema,
  updateCounterStatusSchema,
} from "../src/validators/counter.validator.js";

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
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

function buildAuthenticatedTestApp(getOrganizationId: () => string) {
  const testApp = express();
  testApp.use(express.json());
  testApp.use((req, _res, next) => {
    const orgId = getOrganizationId();
    req.staff = {
      id: "00000000-0000-4000-8000-000000000099",
      organizationId: orgId,
      clerkUserId: "test_clerk_sc_admin",
      name: "Test SC Admin",
      email: "sc-admin@queueflow.test",
      role: "ADMIN",
      isActive: true,
      organization: {
        id: orgId,
        name: "SC Test Org",
        slug: "sc-test-org",
        businessType: "CLINIC",
        isActive: true,
      },
    };
    next();
  });

  const services = express.Router();
  services.get("/", listServicesController);
  services.get(
    "/:serviceId/counters",
    validateRequest({ params: serviceIdForCountersParamSchema }),
    listServiceCountersController
  );
  services.get(
    "/:id",
    validateRequest({ params: serviceIdParamSchema }),
    getServiceByIdController
  );
  services.post("/", validateRequest({ body: createServiceSchema }), createServiceController);
  services.patch(
    "/:id",
    validateRequest({ params: serviceIdParamSchema, body: updateServiceSchema }),
    updateServiceController
  );
  services.patch(
    "/:id/status",
    validateRequest({ params: serviceIdParamSchema, body: updateServiceStatusSchema }),
    updateServiceStatusController
  );

  const counters = express.Router();
  counters.get("/", listCountersController);
  counters.get(
    "/:id",
    validateRequest({ params: counterIdParamSchema }),
    getCounterByIdController
  );
  counters.post("/", validateRequest({ body: createCounterSchema }), createCounterController);
  counters.patch(
    "/:id",
    validateRequest({ params: counterIdParamSchema, body: updateCounterSchema }),
    updateCounterController
  );
  counters.patch(
    "/:id/status",
    validateRequest({ params: counterIdParamSchema, body: updateCounterStatusSchema }),
    updateCounterStatusController
  );
  counters.patch(
    "/:id/assign-staff",
    validateRequest({ params: counterIdParamSchema, body: assignStaffSchema }),
    assignCounterStaffController
  );

  testApp.use("/api/services", services);
  testApp.use("/api/counters", counters);
  testApp.use(notFoundHandler);
  testApp.use(errorHandler);
  return testApp;
}

describe("QueueFlow Milestone 2: Service & Counter APIs", () => {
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
  let activeStaffId: string;
  let inactiveStaffId: string;
  let testCounterNumberBase: number;

  before(async () => {
    realServer = app.listen(0);
    const realAddr = realServer.address();
    if (!realAddr || typeof realAddr === "string") {
      throw new Error("Failed to bind real test server");
    }
    realBaseUrl = `http://127.0.0.1:${realAddr.port}`;

    const authedApp = buildAuthenticatedTestApp(() => organizationId);
    testServer = authedApp.listen(0);
    const testAddr = testServer.address();
    if (!testAddr || typeof testAddr === "string") {
      throw new Error("Failed to bind authed test server");
    }
    testBaseUrl = `http://127.0.0.1:${testAddr.port}`;

    const suffix = Date.now();
    testCounterNumberBase = 80000 + (suffix % 10000);

    const org = await prisma.organization.create({
      data: {
        name: `SC Org ${suffix}`,
        slug: `sc-org-${suffix}`,
        businessType: "CLINIC",
        ownerName: "SC Admin",
        businessEmail: `sc-org-${suffix}@queueflow.test`,
        contactPhone: "+919800000004",
      },
    });
    organizationId = org.id;

    const activeStaff = await prisma.staff.create({
      data: {
        organizationId,
        clerkUserId: `test_clerk_active_${suffix}`,
        name: "Test Active Staff",
        email: `active-${suffix}@queueflow.test`,
        role: "STAFF",
        isActive: true,
      },
    });
    activeStaffId = activeStaff.id;
    createdStaffIds.push(activeStaff.id);

    const inactiveStaff = await prisma.staff.create({
      data: {
        organizationId,
        clerkUserId: `test_clerk_inactive_${suffix}`,
        name: "Test Inactive Staff",
        email: `inactive-${suffix}@queueflow.test`,
        role: "STAFF",
        isActive: false,
      },
    });
    inactiveStaffId = inactiveStaff.id;
    createdStaffIds.push(inactiveStaff.id);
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

  it("blocks unauthenticated POST/PATCH requests while keeping GET endpoints public", async () => {
    const expectedUnauthStatus =
      process.env.CLERK_SECRET_KEY && process.env.CLERK_PUBLISHABLE_KEY ? 401 : 503;

    const getServices = await requestJson(realBaseUrl, "/api/services");
    assert.equal(getServices.status, 200);
    assert.equal(getServices.body.success, true);

    const getCounters = await requestJson(realBaseUrl, "/api/counters");
    assert.equal(getCounters.status, 200);
    assert.equal(getCounters.body.success, true);

    const unauthCreateService = await requestJson(realBaseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "Blocked", estimatedServiceMinutes: 10 }),
    });
    assert.equal(unauthCreateService.status, expectedUnauthStatus);
    assert.equal(unauthCreateService.body.success, false);

    const unauthCreateCounter = await requestJson(realBaseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Blocked",
        counterNumber: testCounterNumberBase + 99,
        serviceId: MISSING_UUID,
      }),
    });
    assert.equal(unauthCreateCounter.status, expectedUnauthStatus);
    assert.equal(unauthCreateCounter.body.success, false);
  });

  it("validates empty names, non-positive durations, and invalid UUIDs", async () => {
    const invalidUuid = await requestJson(testBaseUrl, "/api/services/not-a-uuid");
    assert.equal(invalidUuid.status, 400);
    assert.equal(invalidUuid.body.success, false);

    const emptyName = await requestJson(testBaseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "   ", estimatedServiceMinutes: 10 }),
    });
    assert.equal(emptyName.status, 400);

    const floatDuration = await requestJson(testBaseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "Passport", estimatedServiceMinutes: 10.5 }),
    });
    assert.equal(floatDuration.status, 400);

    const zeroDuration = await requestJson(testBaseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "Passport", estimatedServiceMinutes: 0 }),
    });
    assert.equal(zeroDuration.status, 400);

    const badCounterDuration = await requestJson(testBaseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Counter X",
        counterNumber: testCounterNumberBase + 90,
        serviceId: MISSING_UUID,
        averageServiceMinutes: -3,
      }),
    });
    assert.equal(badCounterDuration.status, 400);
  });

  it("returns 404 for missing service, counter, and staff records", async () => {
    const missingService = await requestJson(testBaseUrl, `/api/services/${MISSING_UUID}`);
    assert.equal(missingService.status, 404);

    const missingCounter = await requestJson(testBaseUrl, `/api/counters/${MISSING_UUID}`);
    assert.equal(missingCounter.status, 404);

    const missingServiceCounters = await requestJson(
      testBaseUrl,
      `/api/services/${MISSING_UUID}/counters`
    );
    assert.equal(missingServiceCounters.status, 404);

    const createCounterMissingService = await requestJson(testBaseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Missing Service Counter",
        counterNumber: testCounterNumberBase + 91,
        serviceId: MISSING_UUID,
      }),
    });
    assert.equal(createCounterMissingService.status, 404);
  });

  it("handles full service & counter lifecycle, duplicate numbers, inactive rules, and token guard", async () => {
    // 1. Create two services
    const s1Res = await requestJson<{ id: string; name: string; isActive: boolean }>(
      testBaseUrl,
      "/api/services",
      {
        method: "POST",
        body: JSON.stringify({
          name: "  General Consultation  ",
          description: "Walk-in consultation",
          estimatedServiceMinutes: 15,
        }),
      }
    );
    assert.equal(s1Res.status, 201);
    assert.equal(s1Res.body.success, true);
    assert.equal(s1Res.body.data?.name, "General Consultation");
    const service1Id = s1Res.body.data!.id;
    createdServiceIds.push(service1Id);

    const s2Res = await requestJson<{ id: string }>(testBaseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({
        name: "Billing Desk",
        estimatedServiceMinutes: 10,
      }),
    });
    assert.equal(s2Res.status, 201);
    const service2Id = s2Res.body.data!.id;
    createdServiceIds.push(service2Id);

    // 2. Update service
    const updateS1 = await requestJson<{ estimatedServiceMinutes: number }>(
      testBaseUrl,
      `/api/services/${service1Id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ estimatedServiceMinutes: 20 }),
      }
    );
    assert.equal(updateS1.status, 200);
    assert.equal(updateS1.body.data?.estimatedServiceMinutes, 20);

    // 3. Reject creating counter with inactive staff
    const badStaffCounter = await requestJson(testBaseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Counter Bad Staff",
        counterNumber: testCounterNumberBase + 1,
        serviceId: service1Id,
        assignedStaffId: inactiveStaffId,
      }),
    });
    assert.equal(badStaffCounter.status, 400);

    // 4. Reject creating counter with non-existent staff
    const missingStaffCounter = await requestJson(testBaseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Counter Missing Staff",
        counterNumber: testCounterNumberBase + 1,
        serviceId: service1Id,
        assignedStaffId: MISSING_UUID,
      }),
    });
    assert.equal(missingStaffCounter.status, 404);

    // 5. Create counter with valid active service & active staff
    const c1Res = await requestJson<{
      id: string;
      counterNumber: number;
      averageServiceMinutes: number;
      assignedStaffId: string | null;
    }>(testBaseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Counter A1",
        counterNumber: testCounterNumberBase + 1,
        serviceId: service1Id,
        assignedStaffId: activeStaffId,
      }),
    });
    assert.equal(c1Res.status, 201);
    assert.equal(c1Res.body.data?.averageServiceMinutes, 20);
    assert.equal(c1Res.body.data?.assignedStaffId, activeStaffId);
    const counter1Id = c1Res.body.data!.id;
    createdCounterIds.push(counter1Id);

    // 6. Duplicate counter number returns 409
    const dupCounter = await requestJson(testBaseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Duplicate Counter",
        counterNumber: testCounterNumberBase + 1,
        serviceId: service1Id,
      }),
    });
    assert.equal(dupCounter.status, 409);

    // 7. GET /api/services/:serviceId/counters returns created counter
    const svcCounters = await requestJson<Array<{ id: string }>>(
      testBaseUrl,
      `/api/services/${service1Id}/counters`
    );
    assert.equal(svcCounters.status, 200);
    assert.ok(svcCounters.body.data?.some((c) => c.id === counter1Id));

    // 8. Prevent deactivating a service with active counters -> 409
    const deactivateBlocked = await requestJson(
      testBaseUrl,
      `/api/services/${service1Id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: false }),
      }
    );
    assert.equal(deactivateBlocked.status, 409);

    // 9. Staff assignment rules on PATCH /api/counters/:id/assign-staff
    const assignInactive = await requestJson(
      testBaseUrl,
      `/api/counters/${counter1Id}/assign-staff`,
      {
        method: "PATCH",
        body: JSON.stringify({ assignedStaffId: inactiveStaffId }),
      }
    );
    assert.equal(assignInactive.status, 400);

    const unassignStaff = await requestJson<{ assignedStaffId: string | null }>(
      testBaseUrl,
      `/api/counters/${counter1Id}/assign-staff`,
      {
        method: "PATCH",
        body: JSON.stringify({ assignedStaffId: null }),
      }
    );
    assert.equal(unassignStaff.status, 200);
    assert.equal(unassignStaff.body.data?.assignedStaffId, null);

    // 10. Prevent changing counter's service if tokens exist -> 409
    const token = await prisma.token.create({
      data: {
        organizationId,
        tokenNumber: 1,
        displayToken: "T001",
        customerName: "Test Customer",
        customerPhone: "9999999999",
        queueDate: new Date("2026-12-13T00:00:00.000Z"),
        serviceId: service1Id,
        counterId: counter1Id,
      },
    });
    createdTokenIds.push(token.id);

    const changeServiceBlocked = await requestJson(testBaseUrl, `/api/counters/${counter1Id}`, {
      method: "PATCH",
      body: JSON.stringify({ serviceId: service2Id }),
    });
    assert.equal(changeServiceBlocked.status, 409);

    // 11. Soft-deactivate counter, then soft-deactivate service, then verify inactive service rejects new counter
    const deactivateCounter = await requestJson<{ isActive: boolean }>(
      testBaseUrl,
      `/api/counters/${counter1Id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: false }),
      }
    );
    assert.equal(deactivateCounter.status, 200);
    assert.equal(deactivateCounter.body.data?.isActive, false);

    const activeCountersList = await requestJson<Array<{ id: string }>>(
      testBaseUrl,
      "/api/counters"
    );
    assert.ok(!activeCountersList.body.data?.some((c) => c.id === counter1Id));

    const deactivateService = await requestJson<{ isActive: boolean }>(
      testBaseUrl,
      `/api/services/${service1Id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: false }),
      }
    );
    assert.equal(deactivateService.status, 200);
    assert.equal(deactivateService.body.data?.isActive, false);

    const counterOnInactiveService = await requestJson(testBaseUrl, "/api/counters", {
      method: "POST",
      body: JSON.stringify({
        name: "Blocked Counter",
        counterNumber: testCounterNumberBase + 2,
        serviceId: service1Id,
      }),
    });
    assert.equal(counterOnInactiveService.status, 400);
  });
});
