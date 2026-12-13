"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const queue_controller_js_1 = require("../controllers/queue.controller.js");
const rateLimit_js_1 = require("../middleware/rateLimit.js");
const validate_js_1 = require("../middleware/validate.js");
const queue_validator_js_1 = require("../validators/queue.validator.js");
const service_validator_js_1 = require("../validators/service.validator.js");
const queueRouter = (0, express_1.Router)();
const publicQueueReadRateLimiter = (0, rateLimit_js_1.createRateLimiter)({
    keyPrefix: "queue-read",
    windowMs: 60 * 1000,
    maxRequests: 180,
    message: "Too many live queue refresh requests right now. Please wait a moment and try again.",
});
queueRouter.get("/:counterId", publicQueueReadRateLimiter, (0, validate_js_1.validateRequest)({
    params: queue_validator_js_1.counterIdQueueParamSchema,
    query: service_validator_js_1.organizationFilterQuerySchema,
}), queue_controller_js_1.getCounterQueueController);
exports.default = queueRouter;
