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

serviceRouter.get(
  "/",
  validateRequest({ query: organizationFilterQuerySchema }),
  listServicesController
);
serviceRouter.get(
  "/:serviceId/counters",
  validateRequest({
    params: serviceIdForCountersParamSchema,
    query: organizationFilterQuerySchema,
  }),
  listServiceCountersController
);
serviceRouter.get(
  "/:id",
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
