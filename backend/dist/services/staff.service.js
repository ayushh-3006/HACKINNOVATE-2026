"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listStaff = listStaff;
exports.createStaff = createStaff;
exports.updateStaff = updateStaff;
const database_js_1 = require("../config/database.js");
const AppError_js_1 = require("../utils/AppError.js");
const STAFF_SELECT = {
    id: true,
    clerkUserId: true,
    name: true,
    email: true,
    role: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
};
async function listStaff() {
    const prisma = (0, database_js_1.getPrismaClient)();
    return prisma.staff.findMany({
        orderBy: { createdAt: "asc" },
        select: STAFF_SELECT,
    });
}
async function createStaff(input) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const existing = await prisma.staff.findUnique({
        where: { clerkUserId: input.clerkUserId },
        select: { id: true },
    });
    if (existing) {
        throw new AppError_js_1.AppError("A staff member with this Clerk user ID already exists", 409, "STAFF_ALREADY_EXISTS");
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
async function updateStaff(id, input, actorStaffId) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const existing = await prisma.staff.findUnique({
        where: { id },
        select: { id: true },
    });
    if (!existing) {
        throw new AppError_js_1.AppError("Staff member not found", 404, "STAFF_NOT_FOUND");
    }
    if (id === actorStaffId && (input.isActive === false || input.role === "STAFF")) {
        throw new AppError_js_1.AppError("Admins cannot deactivate or demote their own active account", 400, "SELF_MODIFICATION_FORBIDDEN");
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
