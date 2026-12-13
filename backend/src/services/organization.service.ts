import { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import type {
  ListOrganizationsQuery,
  RegisterOrganizationInput,
  UpdateOrganizationInput,
} from "../validators/organization.validator.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PUBLIC_ORGANIZATION_SELECT = {
  id: true,
  name: true,
  slug: true,
  businessType: true,
  address: true,
  isActive: true,
  createdAt: true,
  _count: {
    select: {
      services: { where: { isActive: true } },
      counters: { where: { isActive: true } },
    },
  },
} as const;

export const ADMIN_ORGANIZATION_SELECT = {
  id: true,
  name: true,
  slug: true,
  businessType: true,
  ownerName: true,
  businessEmail: true,
  contactPhone: true,
  address: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export function slugifyOrganizationName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function resolveActiveOrganization(filter: {
  organizationId?: string;
  orgSlug?: string;
}) {
  const prisma = getPrismaClient();

  if (!filter.organizationId && !filter.orgSlug) {
    return null;
  }

  const org = await prisma.organization.findFirst({
    where: {
      ...(filter.organizationId ? { id: filter.organizationId } : {}),
      ...(filter.orgSlug ? { slug: filter.orgSlug.trim().toLowerCase() } : {}),
      isActive: true,
    },
    select: PUBLIC_ORGANIZATION_SELECT,
  });

  if (!org) {
    throw new AppError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  }

  return org;
}

export async function listPublicOrganizations(query: ListOrganizationsQuery) {
  const prisma = getPrismaClient();
  const searchTerm = query.search?.trim();

  return prisma.organization.findMany({
    where: {
      isActive: true,
      ...(query.businessType ? { businessType: query.businessType } : {}),
      ...(searchTerm
        ? {
            OR: [
              { name: { contains: searchTerm, mode: "insensitive" } },
              { slug: { contains: searchTerm, mode: "insensitive" } },
              { address: { contains: searchTerm, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ name: "asc" }, { createdAt: "asc" }],
    select: PUBLIC_ORGANIZATION_SELECT,
  });
}

export async function getPublicOrganization(identifier: string) {
  const prisma = getPrismaClient();
  const trimmed = identifier.trim();
  const where: Prisma.OrganizationWhereInput = UUID_REGEX.test(trimmed)
    ? { id: trimmed, isActive: true }
    : { slug: trimmed.toLowerCase(), isActive: true };

  const org = await prisma.organization.findFirst({
    where,
    select: PUBLIC_ORGANIZATION_SELECT,
  });

  if (!org) {
    throw new AppError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  }

  return org;
}

export async function registerOrganization(
  clerkUserId: string,
  input: RegisterOrganizationInput
) {
  const prisma = getPrismaClient();
  const resolvedSlug = input.slug ?? slugifyOrganizationName(input.name);
  const normalizedEmail = input.businessEmail.trim().toLowerCase();

  if (resolvedSlug.length < 2) {
    throw new AppError(
      "Organization slug must contain at least 2 alphanumeric characters",
      400,
      "INVALID_SLUG"
    );
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
      const existingMembership = await tx.staff.findUnique({
        where: { clerkUserId },
        select: { id: true, organizationId: true },
      });

      if (existingMembership) {
        throw new AppError(
          "Authenticated user already belongs to an organization",
          409,
          "USER_ALREADY_REGISTERED"
        );
      }

      const [existingSlug, existingEmail] = await Promise.all([
        tx.organization.findUnique({
          where: { slug: resolvedSlug },
          select: { id: true },
        }),
        tx.organization.findUnique({
          where: { businessEmail: normalizedEmail },
          select: { id: true },
        }),
      ]);

      if (existingSlug) {
        throw new AppError(
          "An organization with this slug already exists",
          409,
          "ORG_SLUG_CONFLICT"
        );
      }

      if (existingEmail) {
        throw new AppError(
          "An organization with this business email already exists",
          409,
          "ORG_EMAIL_CONFLICT"
        );
      }

      const organization = await tx.organization.create({
        data: {
          name: input.name,
          slug: resolvedSlug,
          businessType: input.businessType,
          ownerName: input.ownerName,
          businessEmail: normalizedEmail,
          contactPhone: input.contactPhone,
          address: input.address ?? null,
          isActive: true,
        },
        select: ADMIN_ORGANIZATION_SELECT,
      });

      const staff = await tx.staff.create({
        data: {
          organizationId: organization.id,
          clerkUserId,
          name: input.ownerName,
          email: normalizedEmail,
          role: "ADMIN",
          isActive: true,
        },
        select: {
          id: true,
          organizationId: true,
          clerkUserId: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      return { organization, staff };
      },
      { maxWait: 10000, timeout: 20000 }
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new AppError(
        "Organization slug, email, or owner membership already exists",
        409,
        "ORGANIZATION_CONFLICT"
      );
    }
    throw err;
  }
}

export async function getMyOrganization(organizationId: string) {
  const prisma = getPrismaClient();
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: ADMIN_ORGANIZATION_SELECT,
  });

  if (!org) {
    throw new AppError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  }

  return org;
}

export async function updateMyOrganization(
  organizationId: string,
  input: UpdateOrganizationInput
) {
  const prisma = getPrismaClient();

  if (input.businessEmail !== undefined) {
    const normalizedEmail = input.businessEmail.trim().toLowerCase();
    const conflict = await prisma.organization.findUnique({
      where: { businessEmail: normalizedEmail },
      select: { id: true },
    });
    if (conflict && conflict.id !== organizationId) {
      throw new AppError(
        "An organization with this business email already exists",
        409,
        "ORG_EMAIL_CONFLICT"
      );
    }
  }

  return prisma.organization.update({
    where: { id: organizationId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.businessType !== undefined ? { businessType: input.businessType } : {}),
      ...(input.ownerName !== undefined ? { ownerName: input.ownerName } : {}),
      ...(input.businessEmail !== undefined
        ? { businessEmail: input.businessEmail.trim().toLowerCase() }
        : {}),
      ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
    },
    select: ADMIN_ORGANIZATION_SELECT,
  });
}
