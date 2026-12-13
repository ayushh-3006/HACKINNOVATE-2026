import { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import {
  formatQueueDate,
  getIndiaQueueDateString,
  toQueueDateObject,
} from "../utils/queueDate.js";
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
  name: string;
  counterNumber: number;
  serviceId: string;
  averageServiceMinutes: number;
  isActive: boolean;
}

interface LockedTokenRow {
  id: string;
  status: "WAITING" | "CALLED" | "COMPLETED" | "SKIPPED";
}

async function resolveStaffId(
  tx: Prisma.TransactionClient,
  clerkUserId?: string | null
): Promise<string | null> {
  if (!clerkUserId) {
    return null;
  }
  const staff = await tx.staff.findUnique({
    where: { clerkUserId },
    select: { id: true },
  });
  return staff?.id ?? null;
}

export interface QueueDateOptions {
  queueDateOverride?: string;
}

export async function callNextToken(
  counterId: string,
  clerkUserId?: string | null,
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
          SELECT "id", "name", "counterNumber", "serviceId", "averageServiceMinutes", "isActive"
          FROM "Counter"
          WHERE "id" = ${counterId}
          FOR UPDATE
        `;

        const counter = lockedCounters[0];
        if (!counter) {
          throw new AppError("Counter not found", 404, "COUNTER_NOT_FOUND");
        }
        if (!counter.isActive) {
          throw new AppError(
            "Cannot call next token for an inactive counter",
            400,
            "COUNTER_INACTIVE"
          );
        }

        const existingCalled = await tx.token.findFirst({
          where: {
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
          WHERE "counterId" = ${counterId}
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

        const changedByStaffId = await resolveStaffId(tx, clerkUserId);
        await tx.tokenEvent.create({
          data: {
            tokenId: candidate.id,
            previousStatus: "WAITING",
            newStatus: "CALLED",
            changedByStaffId,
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
      { timeout: 10000 }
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

export async function completeToken(tokenId: string, clerkUserId?: string | null) {
  const prisma = getPrismaClient();

  return prisma.$transaction(
    async (tx) => {
      const lockedTokens = await tx.$queryRaw<LockedTokenRow[]>`
        SELECT "id", "status"
        FROM "Token"
        WHERE "id" = ${tokenId}
        FOR UPDATE
      `;

      const existing = lockedTokens[0];
      if (!existing) {
        throw new AppError("Token not found", 404, "TOKEN_NOT_FOUND");
      }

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

      const changedByStaffId = await resolveStaffId(tx, clerkUserId);
      await tx.tokenEvent.create({
        data: {
          tokenId,
          previousStatus: "CALLED",
          newStatus: "COMPLETED",
          changedByStaffId,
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
    { timeout: 10000 }
  );
}

export async function skipToken(tokenId: string, clerkUserId?: string | null) {
  const prisma = getPrismaClient();

  return prisma.$transaction(
    async (tx) => {
      const lockedTokens = await tx.$queryRaw<LockedTokenRow[]>`
        SELECT "id", "status"
        FROM "Token"
        WHERE "id" = ${tokenId}
        FOR UPDATE
      `;

      const existing = lockedTokens[0];
      if (!existing) {
        throw new AppError("Token not found", 404, "TOKEN_NOT_FOUND");
      }

      if (existing.status !== "CALLED") {
        throw new AppError(
          `Cannot skip token with status ${existing.status}; only CALLED tokens can be skipped`,
          409,
          "INVALID_STATUS_TRANSITION"
        );
      }

      const updated = await tx.token.updateMany({
        where: {
          id: tokenId,
          status: "CALLED",
        },
        data: {
          status: "SKIPPED",
        },
      });

      if (updated.count !== 1) {
        throw new AppError("Token state changed concurrently", 409, "INVALID_STATUS_TRANSITION");
      }

      const changedByStaffId = await resolveStaffId(tx, clerkUserId);
      await tx.tokenEvent.create({
        data: {
          tokenId,
          previousStatus: "CALLED",
          newStatus: "SKIPPED",
          changedByStaffId,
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
    { timeout: 10000 }
  );
}

export async function getCounterQueue(counterId: string, options?: QueueDateOptions) {
  const prisma = getPrismaClient();
  const queueDateStr = options?.queueDateOverride ?? getIndiaQueueDateString();
  const queueDate = toQueueDateObject(queueDateStr);

  const counter = await prisma.counter.findUnique({
    where: { id: counterId },
    select: {
      id: true,
      name: true,
      counterNumber: true,
      averageServiceMinutes: true,
      isActive: true,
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

  const [calledToken, waitingTokens] = await Promise.all([
    prisma.token.findFirst({
      where: {
        counterId,
        queueDate,
        status: "CALLED",
      },
      select: QUEUE_TOKEN_SELECT,
    }),
    prisma.token.findMany({
      where: {
        counterId,
        queueDate,
        status: "WAITING",
      },
      orderBy: [{ createdAt: "asc" }, { tokenNumber: "asc" }],
      select: QUEUE_TOKEN_SELECT,
    }),
  ]);

  return {
    queueDate: queueDateStr,
    counter,
    calledToken,
    totalWaiting: waitingTokens.length,
    waitingTokens,
  };
}
