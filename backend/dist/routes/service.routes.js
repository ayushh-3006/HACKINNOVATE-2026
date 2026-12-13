"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const service_controller_js_1 = require("../controllers/service.controller.js");
const auth_js_1 = require("../middleware/auth.js");
const rateLimit_js_1 = require("../middleware/rateLimit.js");
const validate_js_1 = require("../middleware/validate.js");
const counter_validator_js_1 = require("../validators/counter.validator.js");
const service_validator_js_1 = require("../validators/service.validator.js");
const serviceRouter = (0, express_1.Router)();
const publicServiceReadRateLimiter = (0, rateLimit_js_1.createRateLimiter)({
    keyPrefix: "service-read",
    windowMs: 60 * 1000,
    maxRequests: 180,
    message: "Too many service lookup requests right now. Please wait a moment and try again.",
});
serviceRouter.get("/", publicServiceReadRateLimiter, (0, validate_js_1.validateRequest)({ query: service_validator_js_1.organizationFilterQuerySchema }), service_controller_js_1.listServicesController);
serviceRouter.get("/:serviceId/counters", publicServiceReadRateLimiter, (0, validate_js_1.validateRequest)({
    params: counter_validator_js_1.serviceIdForCountersParamSchema,
    query: service_validator_js_1.organizationFilterQuerySchema,
}), service_controller_js_1.listServiceCountersController);
serviceRouter.get("/:id", publicServiceReadRateLimiter, (0, validate_js_1.validateRequest)({ params: service_validator_js_1.serviceIdParamSchema, query: service_validator_js_1.organizationFilterQuerySchema }), service_controller_js_1.getServiceByIdController);
serviceRouter.post("/", auth_js_1.requireStaff, auth_js_1.requireAdmin, (0, validate_js_1.validateRequest)({ body: service_validator_js_1.createServiceSchema }), service_controller_js_1.createServiceController);
serviceRouter.patch("/:id", auth_js_1.requireStaff, auth_js_1.requireAdmin, (0, validate_js_1.validateRequest)({ params: service_validator_js_1.serviceIdParamSchema, body: service_validator_js_1.updateServiceSchema }), service_controller_js_1.updateServiceController);
serviceRouter.patch("/:id/status", auth_js_1.requireStaff, auth_js_1.requireAdmin, (0, validate_js_1.validateRequest)({ params: service_validator_js_1.serviceIdParamSchema, body: service_validator_js_1.updateServiceStatusSchema }), service_controller_js_1.updateServiceStatusController);
exports.default = serviceRouter;
