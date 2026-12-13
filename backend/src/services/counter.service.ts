import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import type { CreateCounterInput, UpdateCounterInput } from "../validators/counter.validator.js";

const PUBLIC_COUNTER_INCLUDE = {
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

async function assertActiveService(db: DbClient, serviceId: string) {
  const service = await db.service.findUnique({ where: { id: serviceId } });
  if (!service) {
    throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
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

async function assertActiveStaff(db: DbClient, staffId: string) {
  const staff = await db.staff.findUnique({ where: { id: staffId } });
  if (!staff) {
    throw new AppError("Staff member not found", 404, "STAFF_NOT_FOUND");
  }
  if (!staff.isActive) {
    throw new AppError("Cannot assign an inactive staff member", 400, "STAFF_INACTIVE");
  }
  return staff;
}

async function assertUniqueCounterNumber(db: DbClient, counterNumber: number, excludeId?: string) {
  const existing = await db.counter.findUnique({
    where: { counterNumber },
    select: { id: true },
  });

  if (existing && existing.id !== excludeId) {
    throw new AppError(
      `Counter number ${counterNumber} already exists`,
      409,
      "COUNTER_NUMBER_CONFLICT"
    );
  }
}

export async function listActiveCounters() {
  const prisma = getPrismaClient();
  return prisma.counter.findMany({
    where: { isActive: true },
    include: PUBLIC_COUNTER_INCLUDE,
    orderBy: { counterNumber: "asc" },
  });
}

export async function getCounterById(id: string) {
  const prisma = getPrismaClient();
  const counter = await prisma.counter.findUnique({
    where: { id },
    include: PUBLIC_COUNTER_INCLUDE,
  });

  if (!counter) {
    throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
  }

  return counter;
}

export async function listCountersByService(serviceId: string) {
  const prisma = getPrismaClient();
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    select: { id: true },
  });

  if (!service) {
    throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
  }

  return prisma.counter.findMany({
    where: { serviceId, isActive: true },
    include: PUBLIC_COUNTER_INCLUDE,
    orderBy: { counterNumber: "asc" },
  });
}

export async function createCounter(input: CreateCounterInput) {
  const prisma = getPrismaClient();
  const service = await assertActiveService(prisma, input.serviceId);

  if (input.assignedStaffId) {
    await assertActiveStaff(prisma, input.assignedStaffId);
  }

  await assertUniqueCounterNumber(prisma, input.counterNumber);

  return prisma.counter.create({
    data: {
      name: input.name,
      counterNumber: input.counterNumber,
      serviceId: input.serviceId,
      assignedStaffId: input.assignedStaffId ?? null,
      averageServiceMinutes: input.averageServiceMinutes ?? service.estimatedServiceMinutes,
    },
    include: ADMIN_COUNTER_INCLUDE,
  });
}

export async function updateCounter(id: string, input: UpdateCounterInput) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.counter.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
    }

    if (input.serviceId !== undefined && input.serviceId !== existing.serviceId) {
      const associatedTokens = await tx.token.count({
        where: { counterId: id },
      });

      if (associatedTokens > 0) {
        throw new AppError(
          "Cannot change counter service when tokens are associated with this counter",
          409,
          "COUNTER_HAS_TOKENS"
        );
      }

      await assertActiveService(tx, input.serviceId);
    }

    if (input.assignedStaffId !== undefined && input.assignedStaffId !== null) {
      await assertActiveStaff(tx, input.assignedStaffId);
    }

    if (input.counterNumber !== undefined && input.counterNumber !== existing.counterNumber) {
      await assertUniqueCounterNumber(tx, input.counterNumber, id);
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
  });
}

export async function updateCounterStatus(id: string, isActive: boolean) {
  const prisma = getPrismaClient();
  await getCounterById(id);

  return prisma.counter.update({
    where: { id },
    data: { isActive },
    include: ADMIN_COUNTER_INCLUDE,
  });
}

export async function assignCounterStaff(id: string, assignedStaffId: string | null) {
  const prisma = getPrismaClient();
  await getCounterById(id);

  if (assignedStaffId !== null) {
    await assertActiveStaff(prisma, assignedStaffId);
  }

  return prisma.counter.update({
    where: { id },
    data: { assignedStaffId },
    include: ADMIN_COUNTER_INCLUDE,
  });
}
