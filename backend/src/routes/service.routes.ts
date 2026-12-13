import { Router } from "express";
import {
  createServiceController,
  getServiceByIdController,
  listServiceCountersController,
  listServicesController,
  updateServiceController,
  updateServiceStatusController,
} from "../controllers/service.controller.js";
import { requireAdmin, requireStaff } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { validateRequest } from "../middleware/validate.js";
import { serviceIdForCountersParamSchema } from "../validators/counter.validator.js";
import {
  createServiceSchema,
  organizationFilterQuerySchema,
  serviceIdParamSchema,
  updateServiceSchema,
  updateServiceStatusSchema,
} from "../validators/service.validator.js";

const serviceRouter = Router();

const publicServiceReadRateLimiter = createRateLimiter({
  keyPrefix: "service-read",
  windowMs: 60 * 1000,
  maxRequests: 180,
  message: "Too many service lookup requests right now. Please wait a moment and try again.",
});

serviceRouter.get(
  "/",
  publicServiceReadRateLimiter,
  validateRequest({ query: organizationFilterQuerySchema }),
  listServicesController
);
serviceRouter.get(
  "/:serviceId/counters",
  publicServiceReadRateLimiter,
  validateRequest({
    params: serviceIdForCountersParamSchema,
    query: organizationFilterQuerySchema,
  }),
  listServiceCountersController
);
serviceRouter.get(
  "/:id",
  publicServiceReadRateLimiter,
  validateRequest({ params: serviceIdParamSchema, query: organizationFilterQuerySchema }),
  getServiceByIdController
);

serviceRouter.post(
  "/",
  requireStaff,
  requireAdmin,
  validateRequest({ body: createServiceSchema }),
  createServiceController
);
serviceRouter.patch(
  "/:id",
  requireStaff,
  requireAdmin,
  validateRequest({ params: serviceIdParamSchema, body: updateServiceSchema }),
  updateServiceController
);
serviceRouter.patch(
  "/:id/status",
  requireStaff,
  requireAdmin,
  validateRequest({ params: serviceIdParamSchema, body: updateServiceStatusSchema }),
  updateServiceStatusController
);

export default serviceRouter;
