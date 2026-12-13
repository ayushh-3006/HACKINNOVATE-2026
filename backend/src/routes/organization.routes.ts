import { Router } from "express";
import {
  getMyOrganizationController,
  getOrganizationController,
  listOrganizationCountersController,
  listOrganizationsController,
  listOrganizationServicesController,
  registerOrganizationController,
  updateMyOrganizationController,
} from "../controllers/organization.controller.js";
import { authAdapter, requireAdmin, requireAuthenticated, requireStaff } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { validateRequest } from "../middleware/validate.js";
import {
  listOrganizationsQuerySchema,
  organizationIdentifierParamSchema,
  registerOrganizationSchema,
  updateOrganizationSchema,
} from "../validators/organization.validator.js";

const organizationRouter = Router();

const orgRegisterLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyGenerator: (req) => `${req.ip || "ip"}:${authAdapter.getUserId(req) || "anon"}`,
  message: "Too many organization registration attempts. Please try again shortly.",
});

organizationRouter.get(
  "/",
  validateRequest({ query: listOrganizationsQuerySchema }),
  listOrganizationsController
);

organizationRouter.post(
  "/register",
  requireAuthenticated,
  orgRegisterLimiter,
  validateRequest({ body: registerOrganizationSchema }),
  registerOrganizationController
);

organizationRouter.get("/me", requireStaff, getMyOrganizationController);
organizationRouter.patch(
  "/me",
  requireStaff,
  requireAdmin,
  validateRequest({ body: updateOrganizationSchema }),
  updateMyOrganizationController
);

organizationRouter.get(
  "/:id/services",
  validateRequest({ params: organizationIdentifierParamSchema }),
  listOrganizationServicesController
);
organizationRouter.get(
  "/:id/counters",
  validateRequest({ params: organizationIdentifierParamSchema }),
  listOrganizationCountersController
);
organizationRouter.get(
  "/:id",
  validateRequest({ params: organizationIdentifierParamSchema }),
  getOrganizationController
);

export default organizationRouter;
