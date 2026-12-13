"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getHealthStatus = getHealthStatus;
const database_js_1 = require("../config/database.js");
async function getHealthStatus() {
    const db = await (0, database_js_1.checkDatabaseConnection)();
    return {
        httpStatus: db.connected ? 200 : 503,
        body: {
            success: db.connected,
            status: db.connected ? "ok" : "degraded",
            application: "QueueFlow",
            database: {
                status: db.connected ? "connected" : "disconnected",
                ...(db.error ? { error: db.error } : {}),
            },
            timestamp: new Date().toISOString(),
        },
    };
}
