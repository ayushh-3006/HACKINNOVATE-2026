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
async function shutdown(signal) {
    console.log(`Received ${signal}. Shutting down QueueFlow API...`);
    server.close(async () => {
        await (0, database_js_1.disconnectDatabase)();
        process.exit(0);
    });
}
process.on("SIGINT", () => {
    void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});
process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});
