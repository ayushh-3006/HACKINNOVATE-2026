"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listActiveServices = listActiveServices;
exports.getServiceById = getServiceById;
exports.createService = createService;
exports.updateService = updateService;
exports.updateServiceStatus = updateServiceStatus;
const database_js_1 = require("../config/database.js");
const AppError_js_1 = require("../utils/AppError.js");
const organization_service_js_1 = require("./organization.service.js");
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
};
async function listActiveServices(filter) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const org = filter ? await (0, organization_service_js_1.resolveActiveOrganization)(filter) : null;
    return prisma.service.findMany({
        where: {
            isActive: true,
            ...(org ? { organizationId: org.id } : { organization: { isActive: true } }),
        },
        select: SERVICE_SELECT,
        orderBy: { createdAt: "asc" },
    });
}
async function getServiceById(id, filter) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const org = filter ? await (0, organization_service_js_1.resolveActiveOrganization)(filter) : null;
    const service = await prisma.service.findFirst({
        where: {
            id,
            ...(org ? { organizationId: org.id } : {}),
            organization: { isActive: true },
        },
        select: SERVICE_SELECT,
    });
    if (!service) {
        throw new AppError_js_1.AppError("Service not found", 404, "SERVICE_NOT_FOUND");
    }
    return service;
}
async function createService(organizationId, input) {
    const prisma = (0, database_js_1.getPrismaClient)();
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
async function updateService(id, organizationId, input) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const existing = await prisma.service.findUnique({
        where: { id },
        select: { id: true, organizationId: true },
    });
    if (!existing) {
        throw new AppError_js_1.AppError("Service not found", 404, "SERVICE_NOT_FOUND");
    }
    if (existing.organizationId !== organizationId) {
        throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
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
async function updateServiceStatus(id, organizationId, isActive) {
    const prisma = (0, database_js_1.getPrismaClient)();
    return prisma.$transaction(async (tx) => {
        const existing = await tx.service.findUnique({
            where: { id },
            select: { id: true, organizationId: true },
        });
        if (!existing) {
            throw new AppError_js_1.AppError("Service not found", 404, "SERVICE_NOT_FOUND");
        }
        if (existing.organizationId !== organizationId) {
            throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
        }
        if (!isActive) {
            const activeCounters = await tx.counter.count({
                where: { serviceId: id, organizationId, isActive: true },
            });
            if (activeCounters > 0) {
                throw new AppError_js_1.AppError("Cannot deactivate a service that has active counters", 409, "SERVICE_HAS_ACTIVE_COUNTERS");
            }
        }
        return tx.service.update({
            where: { id },
            data: { isActive },
            select: SERVICE_SELECT,
        });
    }, { maxWait: 10000, timeout: 15000 });
}
