import { getPrismaClient } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import type { CreateServiceInput, UpdateServiceInput } from "../validators/service.validator.js";

export async function listActiveServices() {
  const prisma = getPrismaClient();
  return prisma.service.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function getServiceById(id: string) {
  const prisma = getPrismaClient();
  const service = await prisma.service.findUnique({
    where: { id },
  });

  if (!service) {
    throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
  }

  return service;
}

export async function createService(input: CreateServiceInput) {
  const prisma = getPrismaClient();
  return prisma.service.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      estimatedServiceMinutes: input.estimatedServiceMinutes,
    },
  });
}

export async function updateService(id: string, input: UpdateServiceInput) {
  const prisma = getPrismaClient();
  await getServiceById(id);

  return prisma.service.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.estimatedServiceMinutes !== undefined
        ? { estimatedServiceMinutes: input.estimatedServiceMinutes }
        : {}),
    },
  });
}

export async function updateServiceStatus(id: string, isActive: boolean) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.service.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
    }

    if (!isActive) {
      const activeCounters = await tx.counter.count({
        where: { serviceId: id, isActive: true },
      });

      if (activeCounters > 0) {
        throw new AppError(
          "Cannot deactivate a service that has active counters",
          409,
          "SERVICE_HAS_ACTIVE_COUNTERS"
        );
      }
    }

    return tx.service.update({
      where: { id },
      data: { isActive },
    });
  });
}
