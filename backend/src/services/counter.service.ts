import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import type { CreateCounterInput, UpdateCounterInput } from "../validators/counter.validator.js";
import type { OrganizationFilterQuery } from "../validators/service.validator.js";
import { resolveActiveOrganization } from "./organization.service.js";

const PUBLIC_COUNTER_INCLUDE = {
  organization: {
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
    },
  },
  service: {
    select: {
      id: true,
      name: true,
      estimatedServiceMinutes: true,
      isActive: true,
    },
  },
  assignedStaff: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

const ADMIN_COUNTER_INCLUDE = {
  organization: {
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
    },
  },
  service: {
    select: {
      id: true,
      name: true,
      estimatedServiceMinutes: true,
      isActive: true,
    },
  },
  assignedStaff: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
    },
  },
} as const;

type DbClient = Prisma.TransactionClient | ReturnType<typeof getPrismaClient>;

async function assertActiveService(db: DbClient, serviceId: string, organizationId: string) {
  const service = await db.service.findUnique({ where: { id: serviceId } });
  if (!service) {
    throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
  }
  if (service.organizationId !== organizationId) {
    throw new AppError(
      "Access denied for this organization resource",
      403,
      "ORGANIZATION_ACCESS_DENIED"
    );
  }
  if (!service.isActive) {
    throw new AppError(
      "Cannot associate a counter with an inactive service",
      400,
      "SERVICE_INACTIVE"
    );
  }
  return service;
}

async function assertActiveStaff(db: DbClient, staffId: string, organizationId: string) {
  const staff = await db.staff.findUnique({ where: { id: staffId } });
  if (!staff) {
    throw new AppError("Staff member not found", 404, "STAFF_NOT_FOUND");
  }
  if (staff.organizationId !== organizationId) {
    throw new AppError(
      "Access denied for this organization resource",
      403,
      "ORGANIZATION_ACCESS_DENIED"
    );
  }
  if (!staff.isActive) {
    throw new AppError("Cannot assign an inactive staff member", 400, "STAFF_INACTIVE");
  }
  return staff;
}

async function assertUniqueCounterNumber(
  db: DbClient,
  organizationId: string,
  counterNumber: number,
  excludeId?: string
) {
  const existing = await db.counter.findUnique({
    where: {
      organizationId_counterNumber: {
        organizationId,
        counterNumber,
      },
    },
    select: { id: true },
  });

  if (existing && existing.id !== excludeId) {
    throw new AppError(
      `Counter number ${counterNumber} already exists in this organization`,
      409,
      "COUNTER_NUMBER_CONFLICT"
    );
  }
}

export async function listActiveCounters(filter?: OrganizationFilterQuery) {
  const prisma = getPrismaClient();
  const org = filter ? await resolveActiveOrganization(filter) : null;

  return prisma.counter.findMany({
    where: {
      isActive: true,
      ...(org ? { organizationId: org.id } : { organization: { isActive: true } }),
    },
    include: PUBLIC_COUNTER_INCLUDE,
    orderBy: { counterNumber: "asc" },
  });
}

export async function getCounterById(id: string, filter?: OrganizationFilterQuery) {
  const prisma = getPrismaClient();
  const org = filter ? await resolveActiveOrganization(filter) : null;

  const counter = await prisma.counter.findFirst({
    where: {
      id,
      ...(org ? { organizationId: org.id } : {}),
      organization: { isActive: true },
    },
    include: PUBLIC_COUNTER_INCLUDE,
  });

  if (!counter) {
    throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
  }

  return counter;
}

export async function listCountersByService(
  serviceId: string,
  filter?: OrganizationFilterQuery
) {
  const prisma = getPrismaClient();
  const org = filter ? await resolveActiveOrganization(filter) : null;

  const service = await prisma.service.findFirst({
    where: {
      id: serviceId,
      ...(org ? { organizationId: org.id } : {}),
      organization: { isActive: true },
    },
    select: { id: true, organizationId: true },
  });

  if (!service) {
    throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
  }

  return prisma.counter.findMany({
    where: {
      serviceId,
      organizationId: service.organizationId,
      isActive: true,
    },
    include: PUBLIC_COUNTER_INCLUDE,
    orderBy: { counterNumber: "asc" },
  });
}

export async function createCounter(organizationId: string, input: CreateCounterInput) {
  const prisma = getPrismaClient();
  const service = await assertActiveService(prisma, input.serviceId, organizationId);

  if (input.assignedStaffId) {
    await assertActiveStaff(prisma, input.assignedStaffId, organizationId);
  }

  await assertUniqueCounterNumber(prisma, organizationId, input.counterNumber);

  return prisma.counter.create({
    data: {
      organizationId,
      name: input.name,
      counterNumber: input.counterNumber,
      serviceId: input.serviceId,
      assignedStaffId: input.assignedStaffId ?? null,
      averageServiceMinutes: input.averageServiceMinutes ?? service.estimatedServiceMinutes,
    },
    include: ADMIN_COUNTER_INCLUDE,
  });
}

export async function updateCounter(
  id: string,
  organizationId: string,
  input: UpdateCounterInput
) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.counter.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
    }

    if (existing.organizationId !== organizationId) {
      throw new AppError(
        "Access denied for this organization resource",
        403,
        "ORGANIZATION_ACCESS_DENIED"
      );
    }

    if (input.serviceId !== undefined && input.serviceId !== existing.serviceId) {
      const associatedTokens = await tx.token.count({
        where: { counterId: id, organizationId },
      });

      if (associatedTokens > 0) {
        throw new AppError(
          "Cannot change counter service when tokens are associated with this counter",
          409,
          "COUNTER_HAS_TOKENS"
        );
      }

      await assertActiveService(tx, input.serviceId, organizationId);
    }

    if (input.assignedStaffId !== undefined && input.assignedStaffId !== null) {
      await assertActiveStaff(tx, input.assignedStaffId, organizationId);
    }

    if (input.counterNumber !== undefined && input.counterNumber !== existing.counterNumber) {
      await assertUniqueCounterNumber(tx, organizationId, input.counterNumber, id);
    }

    return tx.counter.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.counterNumber !== undefined ? { counterNumber: input.counterNumber } : {}),
        ...(input.serviceId !== undefined ? { serviceId: input.serviceId } : {}),
        ...(input.assignedStaffId !== undefined ? { assignedStaffId: input.assignedStaffId } : {}),
        ...(input.averageServiceMinutes !== undefined
          ? { averageServiceMinutes: input.averageServiceMinutes }
          : {}),
      },
      include: ADMIN_COUNTER_INCLUDE,
    });
  }, { maxWait: 10000, timeout: 15000 });
}

export async function updateCounterStatus(
  id: string,
  organizationId: string,
  isActive: boolean
) {
  const prisma = getPrismaClient();
  const existing = await prisma.counter.findUnique({
    where: { id },
    select: { id: true, organizationId: true },
  });

  if (!existing) {
    throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
  }

  if (existing.organizationId !== organizationId) {
    throw new AppError(
      "Access denied for this organization resource",
      403,
      "ORGANIZATION_ACCESS_DENIED"
    );
  }

  return prisma.counter.update({
    where: { id },
    data: { isActive },
    include: ADMIN_COUNTER_INCLUDE,
  });
}

export async function assignCounterStaff(
  id: string,
  organizationId: string,
  assignedStaffId: string | null
) {
  const prisma = getPrismaClient();
  const existing = await prisma.counter.findUnique({
    where: { id },
    select: { id: true, organizationId: true },
  });

  if (!existing) {
    throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
  }

  if (existing.organizationId !== organizationId) {
    throw new AppError(
      "Access denied for this organization resource",
      403,
      "ORGANIZATION_ACCESS_DENIED"
    );
  }

  if (assignedStaffId !== null) {
    await assertActiveStaff(prisma, assignedStaffId, organizationId);
  }

  return prisma.counter.update({
    where: { id },
    data: { assignedStaffId },
    include: ADMIN_COUNTER_INCLUDE,
  });
}
