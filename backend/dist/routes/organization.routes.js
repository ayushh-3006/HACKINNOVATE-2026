"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const organization_controller_js_1 = require("../controllers/organization.controller.js");
const auth_js_1 = require("../middleware/auth.js");
const rateLimit_js_1 = require("../middleware/rateLimit.js");
const validate_js_1 = require("../middleware/validate.js");
const organization_validator_js_1 = require("../validators/organization.validator.js");
const organizationRouter = (0, express_1.Router)();
const orgRegisterLimiter = (0, rateLimit_js_1.createRateLimiter)({
    windowMs: 15 * 60 * 1000,
    maxRequests: 15,
    keyGenerator: (req) => `${req.ip || "ip"}:${auth_js_1.authAdapter.getUserId(req) || "anon"}`,
    message: "Too many organization registration attempts. Please try again shortly.",
});
organizationRouter.get("/", (0, validate_js_1.validateRequest)({ query: organization_validator_js_1.listOrganizationsQuerySchema }), organization_controller_js_1.listOrganizationsController);
organizationRouter.post("/register", auth_js_1.requireAuthenticated, orgRegisterLimiter, (0, validate_js_1.validateRequest)({ body: organization_validator_js_1.registerOrganizationSchema }), organization_controller_js_1.registerOrganizationController);
organizationRouter.get("/me", auth_js_1.requireStaff, organization_controller_js_1.getMyOrganizationController);
organizationRouter.patch("/me", auth_js_1.requireStaff, auth_js_1.requireAdmin, (0, validate_js_1.validateRequest)({ body: organization_validator_js_1.updateOrganizationSchema }), organization_controller_js_1.updateMyOrganizationController);
organizationRouter.get("/:id/services", (0, validate_js_1.validateRequest)({ params: organization_validator_js_1.organizationIdentifierParamSchema }), organization_controller_js_1.listOrganizationServicesController);
organizationRouter.get("/:id/counters", (0, validate_js_1.validateRequest)({ params: organization_validator_js_1.organizationIdentifierParamSchema }), organization_controller_js_1.listOrganizationCountersController);
organizationRouter.get("/:id", (0, validate_js_1.validateRequest)({ params: organization_validator_js_1.organizationIdentifierParamSchema }), organization_controller_js_1.getOrganizationController);
exports.default = organizationRouter;
