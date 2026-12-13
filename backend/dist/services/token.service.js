"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PUBLIC_TOKEN_SELECT = void 0;
exports.bookToken = bookToken;
exports.getPublicTokenById = getPublicTokenById;
exports.getTokenHistory = getTokenHistory;
const node_crypto_1 = require("node:crypto");
const database_js_1 = require("../config/database.js");
const AppError_js_1 = require("../utils/AppError.js");
const queueDate_js_1 = require("../utils/queueDate.js");
const organization_service_js_1 = require("./organization.service.js");
exports.PUBLIC_TOKEN_SELECT = {
    id: true,
    organizationId: true,
    tokenNumber: true,
    displayToken: true,
    customerName: true,
    status: true,
    queueDate: true,
    calledAt: true,
    completedAt: true,
    createdAt: true,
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
        },
    },
    counter: {
        select: {
            id: true,
            name: true,
            counterNumber: true,
            averageServiceMinutes: true,
        },
    },
};
async function bookToken(input, options) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const queueDateStr = options?.queueDateOverride ?? (0, queueDate_js_1.getIndiaQueueDateString)();
    const queueDate = (0, queueDate_js_1.toQueueDateObject)(queueDateStr);
    return prisma.$transaction(async (tx) => {
        const [service, counter] = await Promise.all([
            tx.service.findUnique({
                where: { id: input.serviceId },
                select: {
                    id: true,
                    organizationId: true,
                    name: true,
                    estimatedServiceMinutes: true,
                    isActive: true,
                    organization: {
                        select: {
                            id: true,
                            name: true,
                            slug: true,
                            businessType: true,
                            isActive: true,
                        },
                    },
                },
            }),
            tx.counter.findUnique({
                where: { id: input.counterId },
                select: {
                    id: true,
                    organizationId: true,
                    name: true,
                    counterNumber: true,
                    serviceId: true,
                    averageServiceMinutes: true,
                    isActive: true,
                },
            }),
        ]);
        if (!service) {
            throw new AppError_js_1.AppError("Service not found", 404, "SERVICE_NOT_FOUND");
        }
        if (!service.organization.isActive) {
            throw new AppError_js_1.AppError("Selected organization is currently inactive", 400, "ORGANIZATION_INACTIVE");
        }
        if (!service.isActive) {
            throw new AppError_js_1.AppError("Selected service is currently inactive", 400, "SERVICE_INACTIVE");
        }
        if (!counter) {
            throw new AppError_js_1.AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
        }
        if (!counter.isActive) {
            throw new AppError_js_1.AppError("Selected counter is currently inactive", 400, "COUNTER_INACTIVE");
        }
        if (input.organizationId && service.organizationId !== input.organizationId) {
            throw new AppError_js_1.AppError("Selected service does not belong to the selected organization", 400, "SERVICE_ORGANIZATION_MISMATCH");
        }
        if (counter.organizationId !== service.organizationId) {
            throw new AppError_js_1.AppError("Selected counter does not belong to the service organization", 400, "COUNTER_ORGANIZATION_MISMATCH");
        }
        if (counter.serviceId !== service.id) {
            throw new AppError_js_1.AppError("Selected counter does not belong to the selected service", 400, "COUNTER_SERVICE_MISMATCH");
        }
        const seqRows = await tx.$queryRaw `
        INSERT INTO "DailyCounterSequence" ("id", "counterId", "queueDate", "lastNumber", "createdAt", "updatedAt")
        VALUES (${(0, node_crypto_1.randomUUID)()}, ${counter.id}, ${queueDateStr}::date, 1, NOW(), NOW())
        ON CONFLICT ("counterId", "queueDate")
        DO UPDATE SET
          "lastNumber" = "DailyCounterSequence"."lastNumber" + 1,
          "updatedAt" = NOW()
        RETURNING "lastNumber"
      `;
        const tokenNumber = seqRows[0]?.lastNumber;
        if (!tokenNumber) {
            throw new AppError_js_1.AppError("Failed to allocate token number", 500, "TOKEN_SEQUENCE_ERROR");
        }
        const displayToken = (0, queueDate_js_1.formatDisplayToken)(counter.counterNumber, tokenNumber);
        const createdToken = await tx.token.create({
            data: {
                organizationId: service.organizationId,
                tokenNumber,
                displayToken,
                customerName: input.customerName,
                customerPhone: input.customerPhone,
                queueDate,
                status: "WAITING",
                serviceId: service.id,
                counterId: counter.id,
                calledAt: null,
                completedAt: null,
            },
            select: {
                id: true,
                organizationId: true,
                tokenNumber: true,
                displayToken: true,
                customerName: true,
                status: true,
                queueDate: true,
                createdAt: true,
            },
        });
        await tx.tokenEvent.create({
            data: {
                tokenId: createdToken.id,
                previousStatus: null,
                newStatus: "WAITING",
                changedByStaffId: null,
            },
        });
        return {
            id: createdToken.id,
            organizationId: createdToken.organizationId,
            tokenNumber: createdToken.tokenNumber,
            displayToken: createdToken.displayToken,
            customerName: createdToken.customerName,
            status: createdToken.status,
            queueDate: (0, queueDate_js_1.formatQueueDate)(createdToken.queueDate),
            organization: {
                id: service.organization.id,
                name: service.organization.name,
                slug: service.organization.slug,
                businessType: service.organization.businessType,
            },
            service: {
                id: service.id,
                name: service.name,
                estimatedServiceMinutes: service.estimatedServiceMinutes,
            },
            counter: {
                id: counter.id,
                name: counter.name,
                counterNumber: counter.counterNumber,
                averageServiceMinutes: counter.averageServiceMinutes,
            },
            createdAt: createdToken.createdAt,
        };
    }, { maxWait: 10000, timeout: 15000 });
}
/**
 * Estimates wait time using counter.averageServiceMinutes.
 * If a CALLED token exists with calledAt, its remaining duration is estimated as
 * max(0, ceil(averageServiceMinutes - elapsedMinutes)); otherwise 0.
 * Total wait = remainingCurrentMinutes + (waitingTokensAhead * averageServiceMinutes).
 */
async function getPublicTokenById(id, filter) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const org = filter ? await (0, organization_service_js_1.resolveActiveOrganization)(filter) : null;
    const token = await prisma.token.findFirst({
        where: {
            id,
            ...(org ? { organizationId: org.id } : {}),
            organization: { isActive: true },
        },
        select: exports.PUBLIC_TOKEN_SELECT,
    });
    if (!token) {
        throw new AppError_js_1.AppError("Token not found", 404, "TOKEN_NOT_FOUND");
    }
    let queuePosition = null;
    let estimatedWaitMinutes = null;
    if (token.status === "CALLED") {
        queuePosition = 0;
        estimatedWaitMinutes = 0;
    }
    else if (token.status === "WAITING") {
        const [aheadCount, calledToken] = await Promise.all([
            prisma.token.count({
                where: {
                    organizationId: token.organizationId,
                    counterId: token.counter.id,
                    queueDate: token.queueDate,
                    status: "WAITING",
                    OR: [
                        { createdAt: { lt: token.createdAt } },
                        {
                            createdAt: token.createdAt,
                            tokenNumber: { lt: token.tokenNumber },
                        },
                    ],
                },
            }),
            prisma.token.findFirst({
                where: {
                    organizationId: token.organizationId,
                    counterId: token.counter.id,
                    queueDate: token.queueDate,
                    status: "CALLED",
                },
                select: { calledAt: true },
            }),
        ]);
        const avgMinutes = token.counter.averageServiceMinutes;
        let remainingCurrentMinutes = 0;
        if (calledToken) {
            if (calledToken.calledAt) {
                const elapsedMinutes = Math.max(0, (Date.now() - calledToken.calledAt.getTime()) / 60000);
                remainingCurrentMinutes = Math.max(0, Math.ceil(avgMinutes - elapsedMinutes));
            }
            else {
                remainingCurrentMinutes = avgMinutes;
            }
        }
        queuePosition = aheadCount + 1;
        estimatedWaitMinutes = remainingCurrentMinutes + aheadCount * avgMinutes;
    }
    return {
        ...token,
        queueDate: (0, queueDate_js_1.formatQueueDate)(token.queueDate),
        queuePosition,
        estimatedWaitMinutes,
    };
}
async function getTokenHistory(tokenId, organizationId) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const token = await prisma.token.findUnique({
        where: { id: tokenId },
        select: {
            id: true,
            organizationId: true,
            displayToken: true,
            customerName: true,
            status: true,
            queueDate: true,
        },
    });
    if (!token) {
        throw new AppError_js_1.AppError("Token not found", 404, "TOKEN_NOT_FOUND");
    }
    if (token.organizationId !== organizationId) {
        throw new AppError_js_1.AppError("Access denied for this organization resource", 403, "ORGANIZATION_ACCESS_DENIED");
    }
    const events = await prisma.tokenEvent.findMany({
        where: { tokenId },
        orderBy: { createdAt: "asc" },
        select: {
            id: true,
            previousStatus: true,
            newStatus: true,
            createdAt: true,
            changedByStaff: {
                select: { name: true },
            },
        },
    });
    return {
        token: {
            id: token.id,
            displayToken: token.displayToken,
            customerName: token.customerName,
            status: token.status,
            queueDate: (0, queueDate_js_1.formatQueueDate)(token.queueDate),
        },
        history: events.map((event) => ({
            id: event.id,
            previousStatus: event.previousStatus,
            newStatus: event.newStatus,
            createdAt: event.createdAt,
            staffName: event.changedByStaff?.name ?? null,
        })),
    };
}
