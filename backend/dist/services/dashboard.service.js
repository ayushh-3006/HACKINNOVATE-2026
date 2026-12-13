"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardOverview = getDashboardOverview;
exports.getDashboardCounters = getDashboardCounters;
exports.getRecentTokens = getRecentTokens;
const database_js_1 = require("../config/database.js");
const queueDate_js_1 = require("../utils/queueDate.js");
async function getDashboardOverview(organizationId, range) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const { startUtc, endExclusiveUtc } = (0, queueDate_js_1.getIndiaDateRangeUtcBounds)(range.from, range.to);
    const [statusGroups, activeServices, activeCounters, activeStaff] = await Promise.all([
        prisma.token.groupBy({
            by: ["status"],
            where: {
                organizationId,
                createdAt: {
                    gte: startUtc,
                    lt: endExclusiveUtc,
                },
            },
            _count: {
                _all: true,
            },
        }),
        prisma.service.count({ where: { organizationId, isActive: true } }),
        prisma.counter.count({ where: { organizationId, isActive: true } }),
        prisma.staff.count({ where: { organizationId, isActive: true } }),
    ]);
    const counts = {
        WAITING: 0,
        CALLED: 0,
        COMPLETED: 0,
        SKIPPED: 0,
        CANCELLED: 0,
    };
    for (const row of statusGroups) {
        counts[row.status] = row._count._all;
    }
    const totalTokens = counts.WAITING + counts.CALLED + counts.COMPLETED + counts.SKIPPED + counts.CANCELLED;
    return {
        organizationId,
        dateRange: {
            from: range.from,
            to: range.to,
        },
        totalTokens,
        waitingTokens: counts.WAITING,
        servingTokens: counts.CALLED,
        completedTokens: counts.COMPLETED,
        skippedTokens: counts.SKIPPED,
        cancelledTokens: counts.CANCELLED,
        activeServices,
        activeCounters,
        activeStaff,
    };
}
async function getDashboardCounters(organizationId, range) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const { startUtc, endExclusiveUtc } = (0, queueDate_js_1.getIndiaDateRangeUtcBounds)(range.from, range.to);
    const todayQueueDate = (0, queueDate_js_1.toQueueDateObject)((0, queueDate_js_1.getIndiaQueueDateString)());
    const activeCounters = await prisma.counter.findMany({
        where: { organizationId, isActive: true },
        orderBy: { counterNumber: "asc" },
        select: {
            id: true,
            name: true,
            counterNumber: true,
            averageServiceMinutes: true,
            service: {
                select: { name: true },
            },
            assignedStaff: {
                select: { name: true },
            },
        },
    });
    if (activeCounters.length === 0) {
        return {
            organizationId,
            dateRange: {
                from: range.from,
                to: range.to,
            },
            counters: [],
        };
    }
    const counterIds = activeCounters.map((c) => c.id);
    const [statusGroups, calledTokens] = await Promise.all([
        prisma.token.groupBy({
            by: ["counterId", "status"],
            where: {
                organizationId,
                counterId: { in: counterIds },
                createdAt: {
                    gte: startUtc,
                    lt: endExclusiveUtc,
                },
            },
            _count: {
                _all: true,
            },
        }),
        prisma.token.findMany({
            where: {
                organizationId,
                counterId: { in: counterIds },
                queueDate: todayQueueDate,
                status: "CALLED",
            },
            select: {
                id: true,
                counterId: true,
                tokenNumber: true,
                displayToken: true,
                customerName: true,
                status: true,
                calledAt: true,
            },
        }),
    ]);
    const countsByCounter = new Map();
    for (const row of statusGroups) {
        let entry = countsByCounter.get(row.counterId);
        if (!entry) {
            entry = { WAITING: 0, COMPLETED: 0, SKIPPED: 0, CANCELLED: 0 };
            countsByCounter.set(row.counterId, entry);
        }
        if (row.status === "WAITING" ||
            row.status === "COMPLETED" ||
            row.status === "SKIPPED" ||
            row.status === "CANCELLED") {
            entry[row.status] = row._count._all;
        }
    }
    const calledByCounter = new Map(calledTokens.map((t) => [
        t.counterId,
        {
            id: t.id,
            tokenNumber: t.tokenNumber,
            displayToken: t.displayToken,
            customerName: t.customerName,
            status: t.status,
            calledAt: t.calledAt,
        },
    ]));
    const counters = activeCounters.map((counter) => {
        const counts = countsByCounter.get(counter.id) ?? {
            WAITING: 0,
            COMPLETED: 0,
            SKIPPED: 0,
            CANCELLED: 0,
        };
        return {
            counterId: counter.id,
            counterName: counter.name,
            counterNumber: counter.counterNumber,
            serviceName: counter.service.name,
            assignedStaffName: counter.assignedStaff?.name ?? null,
            currentCalledToken: calledByCounter.get(counter.id) ?? null,
            waitingTokens: counts.WAITING,
            completedTokens: counts.COMPLETED,
            skippedTokens: counts.SKIPPED,
            cancelledTokens: counts.CANCELLED,
            averageServiceMinutes: counter.averageServiceMinutes,
        };
    });
    return {
        organizationId,
        dateRange: {
            from: range.from,
            to: range.to,
        },
        counters,
    };
}
async function getRecentTokens(organizationId, query) {
    const prisma = (0, database_js_1.getPrismaClient)();
    const where = {
        organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.counterId ? { counterId: query.counterId } : {}),
        ...(query.serviceId ? { serviceId: query.serviceId } : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [totalItems, rows] = await Promise.all([
        prisma.token.count({ where }),
        prisma.token.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { tokenNumber: "desc" }],
            skip,
            take: query.limit,
            select: {
                id: true,
                displayToken: true,
                customerName: true,
                status: true,
                createdAt: true,
                service: {
                    select: { name: true },
                },
                counter: {
                    select: { name: true },
                },
            },
        }),
    ]);
    const items = rows.map((row) => ({
        id: row.id,
        displayToken: row.displayToken,
        customerName: row.customerName,
        status: row.status,
        serviceName: row.service.name,
        counterName: row.counter.name,
        createdAt: row.createdAt,
    }));
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);
    return {
        items,
        pagination: {
            page: query.page,
            limit: query.limit,
            totalItems,
            totalPages,
        },
    };
}
