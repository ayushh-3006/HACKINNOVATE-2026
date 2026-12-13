import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { env } from "./env.js";
import { AppError } from "../utils/AppError.js";

const DB_HEALTH_TIMEOUT_MS = 3000;

let pool: Pool | null = null;

function createPrismaClient(): PrismaClient | null {
  if (!env.DATABASE_URL) {
    return null;
  }

  pool = new Pool({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
  });

  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

export const prisma = createPrismaClient();

export const databaseAdapter = {
  getClient(): PrismaClient {
    if (!prisma) {
      throw new AppError("Database is not configured", 503, "DATABASE_NOT_CONFIGURED");
    }
    return prisma;
  },
};

export function getPrismaClient(): PrismaClient {
  return databaseAdapter.getClient();
}

export interface DatabaseStatus {
  connected: boolean;
  error?: string;
}

export async function checkDatabaseConnection(): Promise<DatabaseStatus> {
  if (!prisma) {
    return {
      connected: false,
      error: "DATABASE_URL is not configured",
    };
  }

  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => reject(new Error("Database connection timed out")), DB_HEALTH_TIMEOUT_MS);
      }),
    ]);
    return { connected: true };
  } catch (err: unknown) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
  }
  if (pool) {
    await pool.end();
  }
}
