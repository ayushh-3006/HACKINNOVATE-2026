"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthCheckController = healthCheckController;
const health_service_js_1 = require("../services/health.service.js");
async function healthCheckController(_req, res, next) {
    try {
        const report = await (0, health_service_js_1.getHealthStatus)();
        res.status(report.httpStatus).json(report.body);
    }
    catch (err) {
        next(err);
    }
}
