"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listActiveCounters = listActiveCounters;
exports.getCounterById = getCounterById;
exports.listCountersByService = listCountersByService;
exports.createCounter = createCounter;
exports.updateCounter = updateCounter;
exports.updateCounterStatus = updateCounterStatus;
exports.assignCounterStaff = assignCounterStaff;
const database_js_1 = require("../config/database.js");
const AppError_js_1 = require("../utils/AppError.js");
const organization_service_js_1 = require("./organization.service.js");
const PUBLIC_COUNTER_INCLUDE = {
    organization: {
        select: {
            id: true,
            name: true,
            slug: true,
            businessType: true,
        },
    },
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
};
const ADMIN_COUNTER_INCLUDE = {
    organization: {
        select: {
            id: true,
            name: true,
            slug: true,
            businessType: true,
        },
    },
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
};
async function assertActiveService(db, serviceId, organizationId) {
    const service = await db.service.findUnique({ where: { id: serviceId } });
    if (!service) {
        throw new AppError_js_1.AppError("Service not found", 404, "SERVICE_NOT_FOUND");
    }
    if (service.organizationId !== organizationId) {
        throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
    }
    if (!service.isActive) {
        throw new AppError_js_1.AppError("Cannot associate a counter with an inactive service", 400, "SERVICE_INACTIVE");
    }
    return service;
}
async function assertActiveStaff(db, staffId, organizationId) {
    const staff = await db.staff.findUnique({ where: { id: staffId } });
    if (!staff) {
        throw new AppError_js_1.AppError("Staff member not found", 404, "STAFF_NOT_FOUND");
    }
    if (staff.organizationId !== organizationId) {
        throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
    }
    if (!staff.isActive) {
        throw new AppError_js_1.AppError("Cannot assign an inactive staff member", 400, "STAFF_INACTIVE");
    }
    return staff;
}
async function assertUniqueCounterNumber(db, organizationId, counterNumber, excludeId) {
    const existing = await db.counter.findUnique({
        where: {
            organizationId_counterNumber: {
                organizationId,
                counterNumber,
            },
        },
        select: { id: true },
    });
    if (existing && existing.id !== excludeId) {
        throw new AppError_js_1.AppError(`Counter number ${counterNumber} already exists in this organization`, 409, "COUNTER_NUMBER_CONFLICT");
    }
}
async function listActiveCounters(filter) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const org = filter ? await (0, organization_service_js_1.resolveActiveOrganization)(filter) : null;
    return prisma.counter.findMany({
        where: {
            isActive: true,
            ...(org ? { organizationId: org.id } : { organization: { isActive: true } }),
        },
        include: PUBLIC_COUNTER_INCLUDE,
        orderBy: { counterNumber: "asc" },
    });
}
async function getCounterById(id, filter) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const org = filter ? await (0, organization_service_js_1.resolveActiveOrganization)(filter) : null;
    const counter = await prisma.counter.findFirst({
        where: {
            id,
            ...(org ? { organizationId: org.id } : {}),
            organization: { isActive: true },
        },
        include: PUBLIC_COUNTER_INCLUDE,
    });
    if (!counter) {
        throw new AppError_js_1.AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
    }
    return counter;
}
async function listCountersByService(serviceId, filter) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const org = filter ? await (0, organization_service_js_1.resolveActiveOrganization)(filter) : null;
    const service = await prisma.service.findFirst({
        where: {
            id: serviceId,
            ...(org ? { organizationId: org.id } : {}),
            organization: { isActive: true },
        },
        select: { id: true, organizationId: true },
    });
    if (!service) {
        throw new AppError_js_1.AppError("Service not found", 404, "SERVICE_NOT_FOUND");
    }
    return prisma.counter.findMany({
        where: {
            serviceId,
            organizationId: service.organizationId,
            isActive: true,
        },
        include: PUBLIC_COUNTER_INCLUDE,
        orderBy: { counterNumber: "asc" },
    });
}
async function createCounter(organizationId, input) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const service = await assertActiveService(prisma, input.serviceId, organizationId);
    if (input.assignedStaffId) {
        await assertActiveStaff(prisma, input.assignedStaffId, organizationId);
    }
    await assertUniqueCounterNumber(prisma, organizationId, input.counterNumber);
    return prisma.counter.create({
        data: {
            organizationId,
            name: input.name,
            counterNumber: input.counterNumber,
            serviceId: input.serviceId,
            assignedStaffId: input.assignedStaffId ?? null,
            averageServiceMinutes: input.averageServiceMinutes ?? service.estimatedServiceMinutes,
        },
        include: ADMIN_COUNTER_INCLUDE,
    });
}
async function updateCounter(id, organizationId, input) {
    const prisma = (0, database_js_1.getPrismaClient)();
    return prisma.$transaction(async (tx) => {
        const existing = await tx.counter.findUnique({ where: { id } });
        if (!existing) {
            throw new AppError_js_1.AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
        }
        if (existing.organizationId !== organizationId) {
            throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
        }
        if (input.serviceId !== undefined && input.serviceId !== existing.serviceId) {
            const associatedTokens = await tx.token.count({
                where: { counterId: id, organizationId },
            });
            if (associatedTokens > 0) {
                throw new AppError_js_1.AppError("Cannot change counter service when tokens are associated with this counter", 409, "COUNTER_HAS_TOKENS");
            }
            await assertActiveService(tx, input.serviceId, organizationId);
        }
        if (input.assignedStaffId !== undefined && input.assignedStaffId !== null) {
            await assertActiveStaff(tx, input.assignedStaffId, organizationId);
        }
        if (input.counterNumber !== undefined && input.counterNumber !== existing.counterNumber) {
            await assertUniqueCounterNumber(tx, organizationId, input.counterNumber, id);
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
    }, { maxWait: 10000, timeout: 15000 });
}
async function updateCounterStatus(id, organizationId, isActive) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const existing = await prisma.counter.findUnique({
        where: { id },
        select: { id: true, organizationId: true },
    });
    if (!existing) {
        throw new AppError_js_1.AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
    }
    if (existing.organizationId !== organizationId) {
        throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
    }
    return prisma.counter.update({
        where: { id },
        data: { isActive },
        include: ADMIN_COUNTER_INCLUDE,
    });
}
async function assignCounterStaff(id, organizationId, assignedStaffId) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const existing = await prisma.counter.findUnique({
        where: { id },
        select: { id: true, organizationId: true },
    });
    if (!existing) {
        throw new AppError_js_1.AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
    }
    if (existing.organizationId !== organizationId) {
        throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
    }
    if (assignedStaffId !== null) {
        await assertActiveStaff(prisma, assignedStaffId, organizationId);
    }
    return prisma.counter.update({
        where: { id },
        data: { assignedStaffId },
        include: ADMIN_COUNTER_INCLUDE,
    });
}
