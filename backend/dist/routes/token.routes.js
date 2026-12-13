"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const token_controller_js_1 = require("../controllers/token.controller.js");
const auth_js_1 = require("../middleware/auth.js");
const rateLimit_js_1 = require("../middleware/rateLimit.js");
const validate_js_1 = require("../middleware/validate.js");
const service_validator_js_1 = require("../validators/service.validator.js");
const token_validator_js_1 = require("../validators/token.validator.js");
const tokenRouter = (0, express_1.Router)();
const tokenBookingRateLimiter = (0, rateLimit_js_1.createRateLimiter)({
    keyPrefix: "token-create",
    windowMs: 10 * 60 * 1000,
    maxRequests: 25,
    message: "Too many token booking requests from this network. Please wait a few minutes and try again.",
});
const publicTokenReadRateLimiter = (0, rateLimit_js_1.createRateLimiter)({
    keyPrefix: "token-read",
    windowMs: 60 * 1000,
    maxRequests: 180,
    message: "Too many token status requests right now. Please slow down polling and try again.",
});
const tokenCancelRateLimiter = (0, rateLimit_js_1.createRateLimiter)({
    keyPrefix: "token-cancel",
    windowMs: 10 * 60 * 1000,
    maxRequests: 15,
    message: "Too many token cancellation attempts. Please wait a few minutes and try again.",
});
tokenRouter.post("/", tokenBookingRateLimiter, (0, validate_js_1.validateRequest)({ body: token_validator_js_1.createTokenSchema }), token_controller_js_1.createTokenController);
tokenRouter.get("/:id/history", auth_js_1.requireStaff, (0, validate_js_1.validateRequest)({ params: token_validator_js_1.tokenIdParamSchema }), token_controller_js_1.getTokenHistoryController);
tokenRouter.get("/:id", publicTokenReadRateLimiter, (0, validate_js_1.validateRequest)({ params: token_validator_js_1.tokenIdParamSchema, query: service_validator_js_1.organizationFilterQuerySchema }), token_controller_js_1.getTokenByIdController);
tokenRouter.post("/:id/complete", auth_js_1.requireStaff, (0, validate_js_1.validateRequest)({ params: token_validator_js_1.tokenIdParamSchema }), token_controller_js_1.completeTokenController);
tokenRouter.post("/:id/skip", auth_js_1.requireStaff, (0, validate_js_1.validateRequest)({ params: token_validator_js_1.tokenIdParamSchema }), token_controller_js_1.skipTokenController);
tokenRouter.post("/:id/cancel", tokenCancelRateLimiter, (0, validate_js_1.validateRequest)({ params: token_validator_js_1.tokenIdParamSchema, body: token_validator_js_1.cancelTokenBodySchema }), auth_js_1.attachOptionalStaffForCancel, token_controller_js_1.cancelTokenController);
exports.default = tokenRouter;
