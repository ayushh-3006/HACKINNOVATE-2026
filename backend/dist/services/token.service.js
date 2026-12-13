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
exports.PUBLIC_TOKEN_SELECT = {
    id: true,
    tokenNumber: true,
    displayToken: true,
    customerName: true,
    status: true,
    queueDate: true,
    calledAt: true,
    completedAt: true,
    createdAt: true,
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
                    name: true,
                    estimatedServiceMinutes: true,
                    isActive: true,
                },
            }),
            tx.counter.findUnique({
                where: { id: input.counterId },
                select: {
                    id: true,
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
        if (!service.isActive) {
            throw new AppError_js_1.AppError("Selected service is currently inactive", 400, "SERVICE_INACTIVE");
        }
        if (!counter) {
            throw new AppError_js_1.AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
        }
        if (!counter.isActive) {
            throw new AppError_js_1.AppError("Selected counter is currently inactive", 400, "COUNTER_INACTIVE");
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
            tokenNumber: createdToken.tokenNumber,
            displayToken: createdToken.displayToken,
            customerName: createdToken.customerName,
            status: createdToken.status,
            queueDate: (0, queueDate_js_1.formatQueueDate)(createdToken.queueDate),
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
async function getPublicTokenById(id) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const token = await prisma.token.findUnique({
        where: { id },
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
async function getTokenHistory(tokenId) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const token = await prisma.token.findUnique({
        where: { id: tokenId },
        select: {
            id: true,
            displayToken: true,
            customerName: true,
            status: true,
            queueDate: true,
        },
    });
    if (!token) {
        throw new AppError_js_1.AppError("Token not found", 404, "TOKEN_NOT_FOUND");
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
            ...token,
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
