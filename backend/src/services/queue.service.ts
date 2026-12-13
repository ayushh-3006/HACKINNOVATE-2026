import { timingSafeEqual } from "node:crypto";
import { Prisma, type TokenStatus } from "@prisma/client";
import { getPrismaClient } from "../config/database.js";
import type { AuthenticatedStaff } from "../middleware/auth.js";
import { AppError } from "../utils/AppError.js";
import {
  formatQueueDate,
  getIndiaQueueDateString,
  toQueueDateObject,
} from "../utils/queueDate.js";
import type { OrganizationFilterQuery } from "../validators/service.validator.js";
import { normalizeIndianPhoneDigits } from "../validators/token.validator.js";
import { resolveActiveOrganization } from "./organization.service.js";
import { PUBLIC_TOKEN_SELECT } from "./token.service.js";

const QUEUE_TOKEN_SELECT = {
  id: true,
  tokenNumber: true,
  displayToken: true,
  customerName: true,
  status: true,
  calledAt: true,
  createdAt: true,
} as const;

interface LockedCounterRow {
  id: string;
  organizationId: string;
  name: string;
  counterNumber: number;
  serviceId: string;
  assignedStaffId: string | null;
  averageServiceMinutes: number;
  isActive: boolean;
}

interface LockedTokenRow {
  id: string;
  organizationId: string;
  status: TokenStatus;
  counterId: string;
  customerPhone: string;
  queueDate: Date;
}

type QueueQueryDb = Prisma.TransactionClient | ReturnType<typeof getPrismaClient>;

function phonesMatch(storedPhone: string, providedPhone: string): boolean {
  const a = Buffer.from(normalizeIndianPhoneDigits(storedPhone), "utf8");
  const b = Buffer.from(normalizeIndianPhoneDigits(providedPhone), "utf8");
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

function computeRemainingCurrentMinutes(
  calledToken: { calledAt: Date | null } | null,
  averageServiceMinutes: number
): number {
  if (!calledToken) return 0;
  if (!calledToken.calledAt) return averageServiceMinutes;
  const elapsedMinutes = Math.max(
    0,
    (Date.now() - calledToken.calledAt.getTime()) / 60000
  );
  return Math.max(0, Math.ceil(averageServiceMinutes - elapsedMinutes));
}

async function fetchCounterQueueSnapshot(
  db: QueueQueryDb,
  organizationId: string,
  counterId: string,
  queueDateStr: string,
  averageServiceMinutes: number
) {
  const queueDate = toQueueDateObject(queueDateStr);

  const [calledToken, rawWaitingTokens] = await Promise.all([
    db.token.findFirst({
      where: {
        organizationId,
        counterId,
        queueDate,
        status: "CALLED",
      },
      select: QUEUE_TOKEN_SELECT,
    }),
    db.token.findMany({
      where: {
        organizationId,
        counterId,
        queueDate,
        status: "WAITING",
      },
      orderBy: [{ createdAt: "asc" }, { tokenNumber: "asc" }],
      select: QUEUE_TOKEN_SELECT,
    }),
  ]);

  const remainingCurrentMinutes = computeRemainingCurrentMinutes(
    calledToken,
    averageServiceMinutes
  );

  const waitingTokens = rawWaitingTokens.map((item, idx) => ({
    ...item,
    queuePosition: idx + 1,
    estimatedWaitMinutes: remainingCurrentMinutes + idx * averageServiceMinutes,
  }));

  return {
    queueDate: queueDateStr,
    counterId,
    calledToken,
    totalWaiting: waitingTokens.length,
    waitingTokens,
  };
}

function assertCounterAuthorization(
  actor: AuthenticatedStaff,
  counter: { organizationId: string; assignedStaffId: string | null; isActive: boolean }
): void {
  if (counter.organizationId !== actor.organizationId) {
    throw new AppError(
      "Access denied for this organization resource",
      403,
      "ORGANIZATION_ACCESS_DENIED"
    );
  }

  if (actor.role !== "ADMIN" && counter.assignedStaffId !== actor.id) {
    throw new AppError(
      "You are not authorized to operate this counter",
      403,
      "COUNTER_ACCESS_DENIED"
    );
  }

  if (!counter.isActive) {
    throw new AppError("Cannot operate an inactive counter", 400, "COUNTER_INACTIVE");
  }
}

export interface QueueDateOptions {
  queueDateOverride?: string;
  filter?: OrganizationFilterQuery;
}

export async function callNextToken(
  counterId: string,
  actor: AuthenticatedStaff,
  options?: QueueDateOptions
) {
  const prisma = getPrismaClient();
  const queueDateStr = options?.queueDateOverride ?? getIndiaQueueDateString();
  const queueDate = toQueueDateObject(queueDateStr);

  try {
    return await prisma.$transaction(
      async (tx) => {
        // Lock the counter row first to serialize concurrent Call Next requests per counter.
        const lockedCounters = await tx.$queryRaw<LockedCounterRow[]>`
          SELECT "id", "organizationId", "name", "counterNumber", "serviceId", "assignedStaffId", "averageServiceMinutes", "isActive"
          FROM "Counter"
          WHERE "id" = ${counterId}
          FOR UPDATE
        `;

        const counter = lockedCounters[0];
        if (!counter) {
          throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
        }

        assertCounterAuthorization(actor, counter);

        const existingCalled = await tx.token.findFirst({
          where: {
            organizationId: actor.organizationId,
            counterId,
            queueDate,
            status: "CALLED",
          },
          select: { id: true },
        });

        if (existingCalled) {
          throw new AppError(
            "A token is already called at this counter",
            409,
            "TOKEN_ALREADY_CALLED"
          );
        }

        const waitingCandidates = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Token"
          WHERE "organizationId" = ${actor.organizationId}
            AND "counterId" = ${counterId}
            AND "queueDate" = ${queueDateStr}::date
            AND "status" = 'WAITING'
          ORDER BY "createdAt" ASC, "tokenNumber" ASC
          LIMIT 1
          FOR UPDATE
        `;

        const candidate = waitingCandidates[0];
        if (!candidate) {
          throw new AppError(
            "No waiting tokens in queue for this counter",
            404,
            "QUEUE_EMPTY"
          );
        }

        const calledAt = new Date();
        const updated = await tx.token.updateMany({
          where: {
            id: candidate.id,
            organizationId: actor.organizationId,
            status: "WAITING",
          },
          data: {
            status: "CALLED",
            calledAt,
          },
        });

        if (updated.count !== 1) {
          throw new AppError("Token state changed concurrently", 409, "CONCURRENT_MODIFICATION");
        }

        await tx.tokenEvent.create({
          data: {
            tokenId: candidate.id,
            previousStatus: "WAITING",
            newStatus: "CALLED",
            changedByStaffId: actor.id,
          },
        });

        const token = await tx.token.findUniqueOrThrow({
          where: { id: candidate.id },
          select: PUBLIC_TOKEN_SELECT,
        });

        return {
          ...token,
          queueDate: formatQueueDate(token.queueDate),
        };
      },
      { maxWait: 10000, timeout: 15000 }
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new AppError(
        "A token is already called at this counter",
        409,
        "TOKEN_ALREADY_CALLED"
      );
    }
    throw err;
  }
}

export async function completeToken(tokenId: string, actor: AuthenticatedStaff) {
  const prisma = getPrismaClient();

  return prisma.$transaction(
    async (tx) => {
      const lockedTokens = await tx.$queryRaw<LockedTokenRow[]>`
        SELECT "id", "organizationId", "status", "counterId"
        FROM "Token"
        WHERE "id" = ${tokenId}
        FOR UPDATE
      `;

      const existing = lockedTokens[0];
      if (!existing) {
        throw new AppError("Token not found", 404, "TOKEN_NOT_FOUND");
      }

      if (existing.organizationId !== actor.organizationId) {
        throw new AppError(
          "Access denied for this organization resource",
          403,
          "ORGANIZATION_ACCESS_DENIED"
        );
      }

      const counter = await tx.counter.findUnique({
        where: { id: existing.counterId },
        select: { id: true, organizationId: true, assignedStaffId: true, isActive: true },
      });
      if (!counter) {
        throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
      }

      assertCounterAuthorization(actor, counter);

      if (existing.status !== "CALLED") {
        throw new AppError(
          `Cannot complete token with status ${existing.status}; only CALLED tokens can be completed`,
          409,
          "INVALID_STATUS_TRANSITION"
        );
      }

      const completedAt = new Date();
      const updated = await tx.token.updateMany({
        where: {
          id: tokenId,
          organizationId: actor.organizationId,
          counterId: counter.id,
          status: "CALLED",
        },
        data: {
          status: "COMPLETED",
          completedAt,
        },
      });

      if (updated.count !== 1) {
        throw new AppError("Token state changed concurrently", 409, "INVALID_STATUS_TRANSITION");
      }

      await tx.tokenEvent.create({
        data: {
          tokenId,
          previousStatus: "CALLED",
          newStatus: "COMPLETED",
          changedByStaffId: actor.id,
        },
      });

      const token = await tx.token.findUniqueOrThrow({
        where: { id: tokenId },
        select: PUBLIC_TOKEN_SELECT,
      });

      return {
        ...token,
        queueDate: formatQueueDate(token.queueDate),
      };
    },
    { maxWait: 10000, timeout: 15000 }
  );
}

export async function skipToken(tokenId: string, actor: AuthenticatedStaff) {
  const prisma = getPrismaClient();

  return prisma.$transaction(
    async (tx) => {
      const lockedTokens = await tx.$queryRaw<LockedTokenRow[]>`
        SELECT "id", "organizationId", "status", "counterId", "customerPhone", "queueDate"
        FROM "Token"
        WHERE "id" = ${tokenId}
        FOR UPDATE
      `;

      const existing = lockedTokens[0];
      if (!existing) {
        throw new AppError("Token not found", 404, "TOKEN_NOT_FOUND");
      }

      if (existing.organizationId !== actor.organizationId) {
        throw new AppError(
          "Access denied for this organization resource",
          403,
          "ORGANIZATION_ACCESS_DENIED"
        );
      }

      const counter = await tx.counter.findUnique({
        where: { id: existing.counterId },
        select: {
          id: true,
          organizationId: true,
          assignedStaffId: true,
          averageServiceMinutes: true,
          isActive: true,
        },
      });
      if (!counter) {
        throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
      }

      assertCounterAuthorization(actor, counter);

      if (existing.status !== "WAITING" && existing.status !== "CALLED") {
        throw new AppError(
          `Cannot skip token with status ${existing.status}; only WAITING or CALLED tokens can be skipped`,
          409,
          "INVALID_STATUS_TRANSITION"
        );
      }

      const updated = await tx.token.updateMany({
        where: {
          id: tokenId,
          organizationId: actor.organizationId,
          counterId: counter.id,
          status: existing.status,
        },
        data: {
          status: "SKIPPED",
        },
      });

      if (updated.count !== 1) {
        throw new AppError("Token state changed concurrently", 409, "INVALID_STATUS_TRANSITION");
      }

      await tx.tokenEvent.create({
        data: {
          tokenId,
          previousStatus: existing.status,
          newStatus: "SKIPPED",
          changedByStaffId: actor.id,
        },
      });

      const [token, updatedQueue] = await Promise.all([
        tx.token.findUniqueOrThrow({
          where: { id: tokenId },
          select: PUBLIC_TOKEN_SELECT,
        }),
        fetchCounterQueueSnapshot(
          tx,
          existing.organizationId,
          counter.id,
          formatQueueDate(existing.queueDate),
          counter.averageServiceMinutes
        ),
      ]);

      return {
        ...token,
        queueDate: formatQueueDate(token.queueDate),
        queuePosition: null,
        estimatedWaitMinutes: null,
        updatedQueue,
      };
    },
    { maxWait: 10000, timeout: 15000 }
  );
}

export interface CancelTokenOptions {
  actor?: AuthenticatedStaff;
  customerPhone?: string;
}

/**
 * Cancels an eligible token inside a row-locked transaction, records a TokenEvent,
 * and returns the updated token + recalculated counter queue snapshot.
 */
export async function cancelToken(tokenId: string, options: CancelTokenOptions) {
  const prisma = getPrismaClient();

  return prisma.$transaction(
    async (tx) => {
      const lockedTokens = await tx.$queryRaw<LockedTokenRow[]>`
        SELECT "id", "organizationId", "status", "counterId", "customerPhone", "queueDate"
        FROM "Token"
        WHERE "id" = ${tokenId}
        FOR UPDATE
      `;

      const existing = lockedTokens[0];
      if (!existing) {
        throw new AppError("Token not found", 404, "TOKEN_NOT_FOUND");
      }

      const counter = await tx.counter.findUnique({
        where: { id: existing.counterId },
        select: {
          id: true,
          organizationId: true,
          assignedStaffId: true,
          averageServiceMinutes: true,
          isActive: true,
        },
      });
      if (!counter) {
        throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
      }

      if (options.actor) {
        if (existing.organizationId !== options.actor.organizationId) {
          throw new AppError(
            "Access denied for this organization resource",
            403,
            "ORGANIZATION_ACCESS_DENIED"
          );
        }

        assertCounterAuthorization(options.actor, counter);

        if (existing.status !== "WAITING" && existing.status !== "CALLED") {
          throw new AppError(
            `Cannot cancel token with status ${existing.status}; only WAITING or CALLED tokens can be cancelled`,
            409,
            "INVALID_STATUS_TRANSITION"
          );
        }
      } else {
        if (!options.customerPhone) {
          throw new AppError(
            "Authentication or booking mobile number verification is required to cancel this token",
            401,
            "CUSTOMER_VERIFICATION_REQUIRED"
          );
        }

        if (!phonesMatch(existing.customerPhone, options.customerPhone)) {
          throw new AppError(
            "Mobile number does not match the booking phone number for this token",
            403,
            "TOKEN_OWNERSHIP_VERIFICATION_FAILED"
          );
        }

        if (existing.status === "CALLED") {
          throw new AppError(
            "This token has already been called to the counter. Please inform counter staff if you need to cancel.",
            409,
            "TOKEN_ALREADY_CALLED"
          );
        }

        if (existing.status !== "WAITING") {
          throw new AppError(
            `Cannot cancel token with status ${existing.status}; only WAITING tokens can be cancelled`,
            409,
            "INVALID_STATUS_TRANSITION"
          );
        }
      }

      const updated = await tx.token.updateMany({
        where: {
          id: tokenId,
          organizationId: existing.organizationId,
          counterId: counter.id,
          status: existing.status,
        },
        data: {
          status: "CANCELLED",
        },
      });

      if (updated.count !== 1) {
        throw new AppError("Token state changed concurrently", 409, "CONCURRENT_MODIFICATION");
      }

      await tx.tokenEvent.create({
        data: {
          tokenId,
          previousStatus: existing.status,
          newStatus: "CANCELLED",
          changedByStaffId: options.actor?.id ?? null,
        },
      });

      const [token, updatedQueue] = await Promise.all([
        tx.token.findUniqueOrThrow({
          where: { id: tokenId },
          select: PUBLIC_TOKEN_SELECT,
        }),
        fetchCounterQueueSnapshot(
          tx,
          existing.organizationId,
          counter.id,
          formatQueueDate(existing.queueDate),
          counter.averageServiceMinutes
        ),
      ]);

      return {
        ...token,
        queueDate: formatQueueDate(token.queueDate),
        queuePosition: null,
        estimatedWaitMinutes: null,
        updatedQueue,
      };
    },
    { maxWait: 10000, timeout: 15000 }
  );
}

export async function getCounterQueue(counterId: string, options?: QueueDateOptions) {
  const prisma = getPrismaClient();
  const org = options?.filter ? await resolveActiveOrganization(options.filter) : null;
  const queueDateStr = options?.queueDateOverride ?? getIndiaQueueDateString();

  const counter = await prisma.counter.findFirst({
    where: {
      id: counterId,
      ...(org ? { organizationId: org.id } : {}),
      organization: { isActive: true },
    },
    select: {
      id: true,
      organizationId: true,
      name: true,
      counterNumber: true,
      averageServiceMinutes: true,
      isActive: true,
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
    },
  });

  if (!counter) {
    throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
  }

  const snapshot = await fetchCounterQueueSnapshot(
    prisma,
    counter.organizationId,
    counterId,
    queueDateStr,
    counter.averageServiceMinutes
  );

  return {
    queueDate: snapshot.queueDate,
    counter,
    calledToken: snapshot.calledToken,
    totalWaiting: snapshot.totalWaiting,
    waitingTokens: snapshot.waitingTokens,
  };
}
