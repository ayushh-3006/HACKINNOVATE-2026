import { getPrismaClient } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import type { CreateStaffInput, UpdateStaffInput } from "../validators/staff.validator.js";

const STAFF_SELECT = {
  id: true,
  organizationId: true,
  clerkUserId: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listStaff(organizationId: string) {
  const prisma = getPrismaClient();
  return prisma.staff.findMany({
    where: { organizationId },
    orderBy: { createdAt: "asc" },
    select: STAFF_SELECT,
  });
}

export async function createStaff(organizationId: string, input: CreateStaffInput) {
  const prisma = getPrismaClient();
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedClerkId = input.clerkUserId?.trim() || null;

  if (normalizedClerkId) {
    const existingByClerk = await prisma.staff.findUnique({
      where: { clerkUserId: normalizedClerkId },
      select: { id: true },
    });

    if (existingByClerk) {
      throw new AppError(
        "A staff member with this Clerk user ID already exists",
        409,
        "STAFF_ALREADY_EXISTS"
      );
    }
  }

  const existingByEmail = await prisma.staff.findFirst({
    where: {
      OR: [
        { organizationId, email: normalizedEmail },
        ...(!normalizedClerkId ? [{ email: normalizedEmail }] : []),
      ],
    },
    select: { id: true, organizationId: true },
  });

  if (existingByEmail) {
    throw new AppError(
      existingByEmail.organizationId === organizationId
        ? "A staff member with this email already exists in your organization"
        : "This email is already associated with another organization account",
      409,
      "STAFF_EMAIL_CONFLICT"
    );
  }

  return prisma.staff.create({
    data: {
      organizationId,
      clerkUserId: normalizedClerkId,
      name: input.name,
      email: normalizedEmail,
      role: input.role,
      isActive: input.isActive ?? true,
    },
    select: STAFF_SELECT,
  });
}

export async function updateStaff(
  id: string,
  organizationId: string,
  input: UpdateStaffInput,
  actorStaffId: string
) {
  const prisma = getPrismaClient();
  const existing = await prisma.staff.findUnique({
    where: { id },
    select: { id: true, organizationId: true },
  });

  if (!existing) {
    throw new AppError("Staff member not found", 404, "STAFF_NOT_FOUND");
  }

  if (existing.organizationId !== organizationId) {
    throw new AppError(
      "Access denied for this organization resource",
      403,
      "ORGANIZATION_ACCESS_DENIED"
    );
  }

  if (id === actorStaffId && (input.isActive === false || input.role === "STAFF")) {
    throw new AppError(
      "Admins cannot deactivate or demote their own active account",
      400,
      "SELF_MODIFICATION_FORBIDDEN"
    );
  }

  if (input.email !== undefined) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const conflict = await prisma.staff.findFirst({
      where: {
        organizationId,
        email: normalizedEmail,
        NOT: { id },
      },
      select: { id: true },
    });
    if (conflict) {
      throw new AppError(
        "A staff member with this email already exists in your organization",
        409,
        "STAFF_EMAIL_CONFLICT"
      );
    }
  }

  return prisma.staff.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    select: STAFF_SELECT,
  });
}
