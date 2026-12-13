"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const health_routes_js_1 = __importDefault(require("./health.routes.js"));
const service_routes_js_1 = __importDefault(require("./service.routes.js"));
const counter_routes_js_1 = __importDefault(require("./counter.routes.js"));
const token_routes_js_1 = __importDefault(require("./token.routes.js"));
const queue_routes_js_1 = __importDefault(require("./queue.routes.js"));
const apiRouter = (0, express_1.Router)();
apiRouter.use(health_routes_js_1.default);
apiRouter.use("/services", service_routes_js_1.default);
apiRouter.use("/counters", counter_routes_js_1.default);
apiRouter.use("/tokens", token_routes_js_1.default);
apiRouter.use("/queue", queue_routes_js_1.default);
exports.default = apiRouter;
