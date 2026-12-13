"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.databaseAdapter = exports.prisma = void 0;
exports.getPrismaClient = getPrismaClient;
exports.checkDatabaseConnection = checkDatabaseConnection;
exports.disconnectDatabase = disconnectDatabase;
const client_1 = require("@prisma/client");
const adapter_pg_1 = require("@prisma/adapter-pg");
const pg_1 = require("pg");
const env_js_1 = require("./env.js");
const AppError_js_1 = require("../utils/AppError.js");
const DB_HEALTH_TIMEOUT_MS = 3000;
let pool = null;
function createPrismaClient() {
    if (!env_js_1.env.DATABASE_URL) {
        return null;
    }
    pool = new pg_1.Pool({
        connectionString: env_js_1.env.DATABASE_URL,
        connectionTimeoutMillis: 10000,
    });
    const adapter = new adapter_pg_1.PrismaPg(pool);
    return new client_1.PrismaClient({ adapter });
}
exports.prisma = createPrismaClient();
exports.databaseAdapter = {
    getClient() {
        if (!exports.prisma) {
            throw new AppError_js_1.AppError("Database is not configured", 503, "DATABASE_NOT_CONFIGURED");
        }
        return exports.prisma;
    },
};
function getPrismaClient() {
    return exports.databaseAdapter.getClient();
}
async function checkDatabaseConnection() {
    if (!exports.prisma) {
        return {
            connected: false,
            error: "DATABASE_URL is not configured",
        };
    }
    try {
        await Promise.race([
            exports.prisma.$queryRaw `SELECT 1`,
            new Promise((_resolve, reject) => {
                setTimeout(() => reject(new Error("Database connection timed out")), DB_HEALTH_TIMEOUT_MS);
            }),
        ]);
        return { connected: true };
    }
    catch (err) {
        return {
            connected: false,
            error: err instanceof Error ? err.message : "Database connection failed",
        };
    }
}
async function disconnectDatabase() {
    if (exports.prisma) {
        await exports.prisma.$disconnect();
    }
    if (pool) {
        await pool.end();
    }
}
