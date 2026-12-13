import { getPrismaClient } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import type { CreateStaffInput, UpdateStaffInput } from "../validators/staff.validator.js";

const STAFF_SELECT = {
  id: true,
  clerkUserId: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listStaff() {
  const prisma = getPrismaClient();
  return prisma.staff.findMany({
    orderBy: { createdAt: "asc" },
    select: STAFF_SELECT,
  });
}

export async function createStaff(input: CreateStaffInput) {
  const prisma = getPrismaClient();
  const existing = await prisma.staff.findUnique({
    where: { clerkUserId: input.clerkUserId },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      "A staff member with this Clerk user ID already exists",
      409,
      "STAFF_ALREADY_EXISTS"
    );
  }

  return prisma.staff.create({
    data: {
      clerkUserId: input.clerkUserId,
      name: input.name,
      email: input.email.toLowerCase(),
      role: input.role,
      isActive: input.isActive ?? true,
    },
    select: STAFF_SELECT,
  });
}

export async function updateStaff(id: string, input: UpdateStaffInput, actorStaffId: string) {
  const prisma = getPrismaClient();
  const existing = await prisma.staff.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError("Staff member not found", 404, "STAFF_NOT_FOUND");
  }

  if (id === actorStaffId && (input.isActive === false || input.role === "STAFF")) {
    throw new AppError(
      "Admins cannot deactivate or demote their own active account",
      400,
      "SELF_MODIFICATION_FORBIDDEN"
    );
  }

  return prisma.staff.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.email !== undefined ? { email: input.email.toLowerCase() } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    select: STAFF_SELECT,
  });
}
