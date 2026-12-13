"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listActiveServices = listActiveServices;
exports.getServiceById = getServiceById;
exports.createService = createService;
exports.updateService = updateService;
exports.updateServiceStatus = updateServiceStatus;
const database_js_1 = require("../config/database.js");
const AppError_js_1 = require("../utils/AppError.js");
async function listActiveServices() {
    const prisma = (0, database_js_1.getPrismaClient)();
    return prisma.service.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
    });
}
async function getServiceById(id) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const service = await prisma.service.findUnique({
        where: { id },
    });
    if (!service) {
        throw new AppError_js_1.AppError("Service not found", 404, "SERVICE_NOT_FOUND");
    }
    return service;
}
async function createService(input) {
    const prisma = (0, database_js_1.getPrismaClient)();
    return prisma.service.create({
        data: {
            name: input.name,
            description: input.description ?? null,
            estimatedServiceMinutes: input.estimatedServiceMinutes,
        },
    });
}
async function updateService(id, input) {
    const prisma = (0, database_js_1.getPrismaClient)();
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
async function updateServiceStatus(id, isActive) {
    const prisma = (0, database_js_1.getPrismaClient)();
    return prisma.$transaction(async (tx) => {
        const existing = await tx.service.findUnique({ where: { id } });
        if (!existing) {
            throw new AppError_js_1.AppError("Service not found", 404, "SERVICE_NOT_FOUND");
        }
        if (!isActive) {
            const activeCounters = await tx.counter.count({
                where: { serviceId: id, isActive: true },
            });
            if (activeCounters > 0) {
                throw new AppError_js_1.AppError("Cannot deactivate a service that has active counters", 409, "SERVICE_HAS_ACTIVE_COUNTERS");
            }
        }
        return tx.service.update({
            where: { id },
            data: { isActive },
        });
    });
}
