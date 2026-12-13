import { getPrismaClient } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import type {
  CreateServiceInput,
  OrganizationFilterQuery,
  UpdateServiceInput,
} from "../validators/service.validator.js";
import { resolveActiveOrganization } from "./organization.service.js";

const SERVICE_SELECT = {
  id: true,
  organizationId: true,
  name: true,
  description: true,
  estimatedServiceMinutes: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  organization: {
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
    },
  },
} as const;

export async function listActiveServices(filter?: OrganizationFilterQuery) {
  const prisma = getPrismaClient();
  const org = filter ? await resolveActiveOrganization(filter) : null;

  return prisma.service.findMany({
    where: {
      isActive: true,
      ...(org ? { organizationId: org.id } : { organization: { isActive: true } }),
    },
    select: SERVICE_SELECT,
    orderBy: { createdAt: "asc" },
  });
}

export async function getServiceById(id: string, filter?: OrganizationFilterQuery) {
  const prisma = getPrismaClient();
  const org = filter ? await resolveActiveOrganization(filter) : null;

  const service = await prisma.service.findFirst({
    where: {
      id,
      ...(org ? { organizationId: org.id } : {}),
      organization: { isActive: true },
    },
    select: SERVICE_SELECT,
  });

  if (!service) {
    throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
  }

  return service;
}

export async function createService(organizationId: string, input: CreateServiceInput) {
  const prisma = getPrismaClient();
  return prisma.service.create({
    data: {
      organizationId,
      name: input.name,
      description: input.description ?? null,
      estimatedServiceMinutes: input.estimatedServiceMinutes,
    },
    select: SERVICE_SELECT,
  });
}

export async function updateService(
  id: string,
  organizationId: string,
  input: UpdateServiceInput
) {
  const prisma = getPrismaClient();
  const existing = await prisma.service.findUnique({
    where: { id },
    select: { id: true, organizationId: true },
  });

  if (!existing) {
    throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
  }

  if (existing.organizationId !== organizationId) {
    throw new AppError(
      "Access denied for this organization resource",
      403,
      "ORGANIZATION_ACCESS_DENIED"
    );
  }

  return prisma.service.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.estimatedServiceMinutes !== undefined
        ? { estimatedServiceMinutes: input.estimatedServiceMinutes }
        : {}),
    },
    select: SERVICE_SELECT,
  });
}

export async function updateServiceStatus(
  id: string,
  organizationId: string,
  isActive: boolean
) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.service.findUnique({
      where: { id },
      select: { id: true, organizationId: true },
    });
    if (!existing) {
      throw new AppError("Service not found", 404, "SERVICE_NOT_FOUND");
    }

    if (existing.organizationId !== organizationId) {
      throw new AppError(
        "Access denied for this organization resource",
        403,
        "ORGANIZATION_ACCESS_DENIED"
      );
    }

    if (!isActive) {
      const activeCounters = await tx.counter.count({
        where: { serviceId: id, organizationId, isActive: true },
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
      select: SERVICE_SELECT,
    });
  }, { maxWait: 10000, timeout: 15000 });
}
