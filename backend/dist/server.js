"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const app_js_1 = __importDefault(require("./app.js"));
const env_js_1 = require("./config/env.js");
const database_js_1 = require("./config/database.js");
const server = app_js_1.default.listen(env_js_1.env.PORT, () => {
    console.log(`QueueFlow API running on port ${env_js_1.env.PORT}`);
});
let isShuttingDown = false;
async function shutdown(signal) {
    if (isShuttingDown) {
        return;
    }
    isShuttingDown = true;
    console.log(`Received ${signal}. Shutting down QueueFlow API...`);
    const forceExitTimer = setTimeout(() => {
        console.error("Forced shutdown after timeout.");
        process.exit(1);
    }, 10_000);
    forceExitTimer.unref();
    server.close(async (closeErr) => {
        try {
            await (0, database_js_1.disconnectDatabase)();
            if (closeErr) {
                console.error("Error closing HTTP server:", closeErr);
                process.exit(1);
            }
            process.exit(0);
        }
        catch (dbErr) {
            console.error("Error disconnecting database:", dbErr);
            process.exit(1);
        }
    });
}
process.on("SIGINT", () => {
    void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});
