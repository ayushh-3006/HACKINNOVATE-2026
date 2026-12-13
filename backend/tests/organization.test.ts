import { after, before, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import app from "../src/app.js";
import { disconnectDatabase, getPrismaClient } from "../src/config/database.js";
import { authAdapter } from "../src/middleware/auth.js";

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

describe("QueueFlow Milestone 8: Multi-Tenant Organizations & Tenant Isolation", () => {
  const prisma = getPrismaClient();
  const createdOrgIds: string[] = [];
  const createdStaffIds: string[] = [];
  const createdServiceIds: string[] = [];
  const createdCounterIds: string[] = [];
  const createdTokenIds: string[] = [];

  let server: Server;
  let baseUrl: string;
  let currentClerkUserId: string | null = null;
  let currentVerifiedEmail: string | null = null;

  before(async () => {
    mock.method(authAdapter, "isConfigured", () => true);
    mock.method(authAdapter, "getUserId", () => currentClerkUserId);
    mock.method(authAdapter, "getVerifiedEmail", async () => currentVerifiedEmail);

    server = app.listen(0);
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Failed to bind M8 test server");
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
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
    if (createdOrgIds.length > 0) {
      await prisma.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
    }

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
  });

  it("registers organizations atomically, enforces validation, and blocks duplicates/unauth", async () => {
    const suffix = Date.now();

    // Unauthenticated registration -> 401
    currentClerkUserId = null;
    const unauth = await requestJson(baseUrl, "/api/organizations/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Unauth Clinic",
        businessType: "CLINIC",
        ownerName: "Dr. Nobody",
        businessEmail: `unauth-${suffix}@clinic.test`,
        contactPhone: "9876543210",
      }),
    });
    assert.equal(unauth.status, 401);

    // Authenticated invalid payload -> 400
    currentClerkUserId = `clerk_m8_owner_a_${suffix}`;
    // Before registration, new Clerk user is blocked from staff-only APIs (403 STAFF_NOT_REGISTERED)
    const preRegMe = await requestJson(baseUrl, "/api/staff/me");
    assert.equal(preRegMe.status, 403);
    assert.equal(preRegMe.body.error?.code, "STAFF_NOT_REGISTERED");

    const preRegDash = await requestJson(baseUrl, "/api/dashboard/overview");
    assert.equal(preRegDash.status, 403);
    assert.equal(preRegDash.body.error?.code, "STAFF_NOT_REGISTERED");

    const invalid = await requestJson(baseUrl, "/api/organizations/register", {
      method: "POST",
      body: JSON.stringify({
        name: "X",
        businessType: "INVALID_TYPE",
        ownerName: "",
        businessEmail: "not-an-email",
        contactPhone: "123",
      }),
    });
    assert.equal(invalid.status, 400);

    const invalidPhones = [
      "987654321",       // 9 digits (< 10)
      "98765432101",     // 11 digits (> 10)
      "987654321012",    // 12 digits (> 10)
      "919876543210",    // 12 digits without +91
      "+919876543",      // +91 counted as 10 chars (only 7 national digits)
      "+91 98765432101", // +91 + 11 digits
      "98765abc10",      // alphabetic characters
      "(98765) 43210",   // unwanted special characters
      "1234567890",      // invalid Indian mobile starting digit
    ];

    for (const badPhone of invalidPhones) {
      const badPhoneRes = await requestJson(baseUrl, "/api/organizations/register", {
        method: "POST",
        body: JSON.stringify({
          name: `Invalid Phone Org ${suffix}`,
          slug: `invalid-phone-${suffix}`,
          businessType: "CLINIC",
          ownerName: "Dr. Aditi Sharma",
          businessEmail: `badphone-${suffix}@clinic.test`,
          contactPhone: badPhone,
        }),
      });
      assert.equal(badPhoneRes.status, 400, `Expected 400 for phone ${badPhone}`);
      assert.equal(
        badPhoneRes.body.message,
        "contactPhone: Enter a valid 10-digit mobile number."
      );
    }

    // Valid registration for Org A (client spoofed clerkUserId/role ignored)
    const regA = await requestJson<{
      organization: { id: string; slug: string; businessType: string; name: string };
      staff: { id: string; organizationId: string; clerkUserId: string; role: string };
    }>(baseUrl, "/api/organizations/register", {
      method: "POST",
      body: JSON.stringify({
        name: `CityCare Clinic ${suffix}`,
        slug: `citycare-clinic-${suffix}`,
        businessType: "CLINIC",
        ownerName: "Dr. Aditi Sharma",
        businessEmail: `aditi-${suffix}@citycare.test`,
        contactPhone: "+91 98765 43210",
        address: "12 MG Road, Bengaluru",
        clerkUserId: "spoofed_clerk_id",
        role: "STAFF",
      }),
    });
    assert.equal(regA.status, 201);
    assert.equal(regA.body.success, true);
    assert.ok(regA.body.data);
    const orgA = regA.body.data.organization;
    const adminA = regA.body.data.staff;
    createdOrgIds.push(orgA.id);
    createdStaffIds.push(adminA.id);

    assert.equal(adminA.organizationId, orgA.id);
    assert.equal(adminA.clerkUserId, currentClerkUserId);
    assert.equal(adminA.role, "ADMIN");

    // Immediately after registration, owner accesses /api/staff/me and org dashboard as ADMIN
    const [postRegMe, postRegDash] = await Promise.all([
      requestJson<{ id: string; role: string; organizationId: string }>(
        baseUrl,
        "/api/staff/me"
      ),
      requestJson<{ organizationId: string }>(baseUrl, "/api/dashboard/overview"),
    ]);
    assert.equal(postRegMe.status, 200);
    assert.equal(postRegMe.body.data?.role, "ADMIN");
    assert.equal(postRegMe.body.data?.organizationId, orgA.id);
    assert.equal(postRegDash.status, 200);
    assert.equal(postRegDash.body.data?.organizationId, orgA.id);

    // Duplicate registration by same Clerk user -> 409
    const dupOwner = await requestJson(baseUrl, "/api/organizations/register", {
      method: "POST",
      body: JSON.stringify({
        name: `Another Clinic ${suffix}`,
        slug: `another-clinic-${suffix}`,
        businessType: "HOSPITAL",
        ownerName: "Dr. Aditi Sharma",
        businessEmail: `aditi-second-${suffix}@citycare.test`,
        contactPhone: "9876543211",
      }),
    });
    assert.equal(dupOwner.status, 409);

    // Duplicate slug by different Clerk user -> 409
    currentClerkUserId = `clerk_m8_owner_b_${suffix}`;
    const dupSlug = await requestJson(baseUrl, "/api/organizations/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Other Brand",
        slug: `citycare-clinic-${suffix}`,
        businessType: "SALON",
        ownerName: "Rohan Kapoor",
        businessEmail: `rohan-${suffix}@salon.test`,
        contactPhone: "9876543212",
      }),
    });
    assert.equal(dupSlug.status, 409);

    // Register Org B cleanly
    const regB = await requestJson<{
      organization: { id: string; slug: string; name: string };
      staff: { id: string; organizationId: string; role: string };
    }>(baseUrl, "/api/organizations/register", {
      method: "POST",
      body: JSON.stringify({
        name: `Apex Salon ${suffix}`,
        slug: `apex-salon-${suffix}`,
        businessType: "SALON",
        ownerName: "Rohan Kapoor",
        businessEmail: `rohan-${suffix}@salon.test`,
        contactPhone: "9876543212",
      }),
    });
    assert.equal(regB.status, 201);
    assert.ok(regB.body.data);
    createdOrgIds.push(regB.body.data.organization.id);
    createdStaffIds.push(regB.body.data.staff.id);

    // Public organization list exposes safe fields only (no owner/email/phone)
    currentClerkUserId = null;
    const listPublic = await requestJson<Array<Record<string, unknown>>>(
      baseUrl,
      `/api/organizations?search=${encodeURIComponent(String(suffix))}`
    );
    assert.equal(listPublic.status, 200);
    assert.equal(listPublic.body.data?.length, 2);
    for (const item of listPublic.body.data ?? []) {
      assert.equal("businessEmail" in item, false);
      assert.equal("contactPhone" in item, false);
      assert.equal("ownerName" in item, false);
    }
  });

  it("enforces strict tenant isolation across services, counters, staff, queue, tokens, and dashboard", async () => {
    const suffix = Date.now() + 1;
    const ownerAClerk = `clerk_m8_iso_admin_a_${suffix}`;
    const ownerBClerk = `clerk_m8_iso_admin_b_${suffix}`;
    const staffAClerk = `clerk_m8_iso_staff_a_${suffix}`;

    // Register Org A
    currentClerkUserId = ownerAClerk;
    const regA = await requestJson<{
      organization: { id: string; slug: string };
      staff: { id: string };
    }>(baseUrl, "/api/organizations/register", {
      method: "POST",
      body: JSON.stringify({
        name: `CityCare Iso ${suffix}`,
        slug: `citycare-iso-${suffix}`,
        businessType: "CLINIC",
        ownerName: "Owner A",
        businessEmail: `iso-a-${suffix}@citycare.test`,
        contactPhone: "9876500001",
      }),
    });
    assert.equal(regA.status, 201);
    const orgAId = regA.body.data!.organization.id;
    createdOrgIds.push(orgAId);
    createdStaffIds.push(regA.body.data!.staff.id);

    // Org A Admin creates Service A and Staff A (including pending email invite)
    const svcA = await requestJson<{ id: string }>(baseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "General OPD", estimatedServiceMinutes: 10 }),
    });
    assert.equal(svcA.status, 201);
    const serviceAId = svcA.body.data!.id;
    createdServiceIds.push(serviceAId);

    const pendingEmail = `nurse-a-${suffix}@citycare.test`;
    const inviteStaffA = await requestJson<{ id: string; clerkUserId: string | null }>(
      baseUrl,
      "/api/staff",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Nurse Meera",
          email: pendingEmail,
          role: "STAFF",
        }),
      }
    );
    assert.equal(inviteStaffA.status, 201);
    assert.equal(inviteStaffA.body.data!.clerkUserId, null);
    const staffAId = inviteStaffA.body.data!.id;
    createdStaffIds.push(staffAId);

    // Org A Admin creates Counter #1 assigned to Nurse Meera
    const cntA = await requestJson<{ id: string; counterNumber: number }>(
      baseUrl,
      "/api/counters",
      {
        method: "POST",
        body: JSON.stringify({
          name: "OPD Counter 1",
          counterNumber: 1,
          serviceId: serviceAId,
          assignedStaffId: staffAId,
          averageServiceMinutes: 10,
        }),
      }
    );
    assert.equal(cntA.status, 201);
    const counterAId = cntA.body.data!.id;
    createdCounterIds.push(counterAId);

    // Register Org B and create its own Service B and Counter #1 (same counterNumber=1 allowed across orgs!)
    currentClerkUserId = ownerBClerk;
    const regB = await requestJson<{
      organization: { id: string; slug: string };
      staff: { id: string };
    }>(baseUrl, "/api/organizations/register", {
      method: "POST",
      body: JSON.stringify({
        name: `Metro Bank ${suffix}`,
        slug: `metro-bank-${suffix}`,
        businessType: "BANK",
        ownerName: "Owner B",
        businessEmail: `iso-b-${suffix}@bank.test`,
        contactPhone: "9876500002",
      }),
    });
    assert.equal(regB.status, 201);
    const orgBId = regB.body.data!.organization.id;
    createdOrgIds.push(orgBId);
    createdStaffIds.push(regB.body.data!.staff.id);

    const svcB = await requestJson<{ id: string }>(baseUrl, "/api/services", {
      method: "POST",
      body: JSON.stringify({ name: "Cashier Desk", estimatedServiceMinutes: 8 }),
    });
    assert.equal(svcB.status, 201);
    const serviceBId = svcB.body.data!.id;
    createdServiceIds.push(serviceBId);

    const cntB = await requestJson<{ id: string; counterNumber: number }>(
      baseUrl,
      "/api/counters",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Teller 1",
          counterNumber: 1,
          serviceId: serviceBId,
          averageServiceMinutes: 8,
        }),
      }
    );
    assert.equal(cntB.status, 201);
    const counterBId = cntB.body.data!.id;
    createdCounterIds.push(counterBId);

    // Public customer books token in Org A and Org B
    currentClerkUserId = null;
    const crossBook = await requestJson(baseUrl, "/api/tokens", {
      method: "POST",
      body: JSON.stringify({
        organizationId: orgBId,
        customerName: "Cross Org",
        customerPhone: "9876543210",
        serviceId: serviceAId,
        counterId: counterAId,
      }),
    });
    assert.equal(crossBook.status, 400);

    const bookA = await requestJson<{ id: string; organizationId: string }>(
      baseUrl,
      "/api/tokens",
      {
        method: "POST",
        body: JSON.stringify({
          organizationId: orgAId,
          customerName: "Patient One",
          customerPhone: "9876543210",
          serviceId: serviceAId,
          counterId: counterAId,
        }),
      }
    );
    assert.equal(bookA.status, 201);
    const tokenAId = bookA.body.data!.id;
    createdTokenIds.push(tokenAId);
    assert.equal(bookA.body.data!.organizationId, orgAId);

    const bookB = await requestJson<{ id: string; organizationId: string }>(
      baseUrl,
      "/api/tokens",
      {
        method: "POST",
        body: JSON.stringify({
          organizationId: orgBId,
          customerName: "Bank Visitor",
          customerPhone: "9876543211",
          serviceId: serviceBId,
          counterId: counterBId,
        }),
      }
    );
    assert.equal(bookB.status, 201);
    const tokenBId = bookB.body.data!.id;
    createdTokenIds.push(tokenBId);

    // Public tracking with wrong organizationId returns 404 (no cross-tenant leakage)
    const probeTokenB = await requestJson(
      baseUrl,
      `/api/tokens/${tokenBId}?organizationId=${orgAId}`
    );
    assert.equal(probeTokenB.status, 404);

    // Nurse Meera claims pending invite on first Clerk login with verified email
    currentClerkUserId = staffAClerk;
    currentVerifiedEmail = pendingEmail;
    const meRes = await requestJson<{ id: string; organizationId: string; role: string }>(
      baseUrl,
      "/api/staff/me"
    );
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data!.id, staffAId);
    assert.equal(meRes.body.data!.organizationId, orgAId);
    assert.equal(meRes.body.data!.role, "STAFF");
    currentVerifiedEmail = null;

    // Org A STAFF cannot create ADMIN -> 403
    const staffCreateAdmin = await requestJson(baseUrl, "/api/staff", {
      method: "POST",
      body: JSON.stringify({
        name: "Rogue Admin",
        email: `rogue-${suffix}@citycare.test`,
        role: "ADMIN",
      }),
    });
    assert.equal(staffCreateAdmin.status, 403);

    // Org A Admin CANNOT access or mutate Org B resources -> 403 ORGANIZATION_ACCESS_DENIED
    currentClerkUserId = ownerAClerk;
    const [
      crossSvcPatch,
      crossCntCreate,
      crossStaffList,
      crossCallNext,
      crossTokenHistory,
      crossDashRecent,
      crossDashOverview,
    ] = await Promise.all([
      requestJson(baseUrl, `/api/services/${serviceBId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: "Hijacked" }),
      }),
      requestJson(baseUrl, "/api/counters", {
        method: "POST",
        body: JSON.stringify({
          name: "Cross Counter",
          counterNumber: 99,
          serviceId: serviceBId,
        }),
      }),
      requestJson<Array<{ organizationId: string }>>(baseUrl, "/api/staff"),
      requestJson(baseUrl, `/api/counters/${counterBId}/call-next`, { method: "POST" }),
      requestJson(baseUrl, `/api/tokens/${tokenBId}/history`),
      requestJson<{ items: Array<{ id: string }> }>(
        baseUrl,
        `/api/dashboard/recent-tokens?counterId=${counterBId}`
      ),
      requestJson<{ totalTokens: number }>(baseUrl, "/api/dashboard/overview"),
    ]);

    assert.equal(crossSvcPatch.status, 403);
    assert.equal(crossCntCreate.status, 403);
    assert.equal(crossStaffList.status, 200);
    assert.ok(crossStaffList.body.data!.every((s) => s.organizationId === orgAId));
    assert.equal(crossCallNext.status, 403);
    assert.equal(crossTokenHistory.status, 403);
    assert.equal(crossDashRecent.status, 200);
    assert.equal(crossDashRecent.body.data!.items.length, 0);
    assert.equal(crossDashOverview.status, 200);
    assert.equal(crossDashOverview.body.data!.totalTokens, 1);

    // Org B Admin calls next on Counter B -> works, and Org A Admin cannot complete Org B's token!
    currentClerkUserId = ownerBClerk;
    const calledB = await requestJson<{ id: string; status: string }>(
      baseUrl,
      `/api/counters/${counterBId}/call-next`,
      { method: "POST" }
    );
    assert.equal(calledB.status, 200);
    assert.equal(calledB.body.data!.status, "CALLED");

    currentClerkUserId = ownerAClerk;
    const crossComplete = await requestJson(baseUrl, `/api/tokens/${tokenBId}/complete`, {
      method: "POST",
    });
    assert.equal(crossComplete.status, 403);

    const crossSkip = await requestJson(baseUrl, `/api/tokens/${tokenBId}/skip`, {
      method: "POST",
    });
    assert.equal(crossSkip.status, 403);

    // Org B Admin completes Token B cleanly
    currentClerkUserId = ownerBClerk;
    const completedB = await requestJson<{ status: string }>(
      baseUrl,
      `/api/tokens/${tokenBId}/complete`,
      { method: "POST" }
    );
    assert.equal(completedB.status, 200);
    assert.equal(completedB.body.data!.status, "COMPLETED");
  });
});
