"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const counter_controller_js_1 = require("../controllers/counter.controller.js");
const queue_controller_js_1 = require("../controllers/queue.controller.js");
const auth_js_1 = require("../middleware/auth.js");
const rateLimit_js_1 = require("../middleware/rateLimit.js");
const validate_js_1 = require("../middleware/validate.js");
const counter_validator_js_1 = require("../validators/counter.validator.js");
const queue_validator_js_1 = require("../validators/queue.validator.js");
const service_validator_js_1 = require("../validators/service.validator.js");
const counterRouter = (0, express_1.Router)();
const publicCounterReadRateLimiter = (0, rateLimit_js_1.createRateLimiter)({
    keyPrefix: "counter-read",
    windowMs: 60 * 1000,
    maxRequests: 180,
    message: "Too many counter lookup requests right now. Please wait a moment and try again.",
});
counterRouter.get("/", publicCounterReadRateLimiter, (0, validate_js_1.validateRequest)({ query: service_validator_js_1.organizationFilterQuerySchema }), counter_controller_js_1.listCountersController);
counterRouter.get("/:id", publicCounterReadRateLimiter, (0, validate_js_1.validateRequest)({ params: counter_validator_js_1.counterIdParamSchema, query: service_validator_js_1.organizationFilterQuerySchema }), counter_controller_js_1.getCounterByIdController);
counterRouter.post("/", auth_js_1.requireStaff, auth_js_1.requireAdmin, (0, validate_js_1.validateRequest)({ body: counter_validator_js_1.createCounterSchema }), counter_controller_js_1.createCounterController);
counterRouter.post("/:counterId/call-next", auth_js_1.requireStaff, (0, validate_js_1.validateRequest)({ params: queue_validator_js_1.counterIdQueueParamSchema }), queue_controller_js_1.callNextTokenController);
counterRouter.patch("/:id", auth_js_1.requireStaff, auth_js_1.requireAdmin, (0, validate_js_1.validateRequest)({ params: counter_validator_js_1.counterIdParamSchema, body: counter_validator_js_1.updateCounterSchema }), counter_controller_js_1.updateCounterController);
counterRouter.patch("/:id/status", auth_js_1.requireStaff, auth_js_1.requireAdmin, (0, validate_js_1.validateRequest)({ params: counter_validator_js_1.counterIdParamSchema, body: counter_validator_js_1.updateCounterStatusSchema }), counter_controller_js_1.updateCounterStatusController);
counterRouter.patch("/:id/assign-staff", auth_js_1.requireStaff, auth_js_1.requireAdmin, (0, validate_js_1.validateRequest)({ params: counter_validator_js_1.counterIdParamSchema, body: counter_validator_js_1.assignStaffSchema }), counter_controller_js_1.assignCounterStaffController);
exports.default = counterRouter;
