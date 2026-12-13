"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listStaff = listStaff;
exports.createStaff = createStaff;
exports.updateStaff = updateStaff;
const database_js_1 = require("../config/database.js");
const AppError_js_1 = require("../utils/AppError.js");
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
};
async function listStaff(organizationId) {
    const prisma = (0, database_js_1.getPrismaClient)();
    return prisma.staff.findMany({
        where: { organizationId },
        orderBy: { createdAt: "asc" },
        select: STAFF_SELECT,
    });
}
async function createStaff(organizationId, input) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const normalizedEmail = input.email.trim().toLowerCase();
    const normalizedClerkId = input.clerkUserId?.trim() || null;
    if (normalizedClerkId) {
        const existingByClerk = await prisma.staff.findUnique({
            where: { clerkUserId: normalizedClerkId },
            select: { id: true },
        });
        if (existingByClerk) {
            throw new AppError_js_1.AppError("A staff member with this Clerk user ID already exists", 409, "STAFF_ALREADY_EXISTS");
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
        throw new AppError_js_1.AppError(existingByEmail.organizationId === organizationId
            ? "A staff member with this email already exists in your organization"
            : "This email is already associated with another organization account", 409, "STAFF_EMAIL_CONFLICT");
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
async function updateStaff(id, organizationId, input, actorStaffId) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const existing = await prisma.staff.findUnique({
        where: { id },
        select: { id: true, organizationId: true },
    });
    if (!existing) {
        throw new AppError_js_1.AppError("Staff member not found", 404, "STAFF_NOT_FOUND");
    }
    if (existing.organizationId !== organizationId) {
        throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
    }
    if (id === actorStaffId && (input.isActive === false || input.role === "STAFF")) {
        throw new AppError_js_1.AppError("Admins cannot deactivate or demote their own active account", 400, "SELF_MODIFICATION_FORBIDDEN");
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
            throw new AppError_js_1.AppError("A staff member with this email already exists in your organization", 409, "STAFF_EMAIL_CONFLICT");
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
