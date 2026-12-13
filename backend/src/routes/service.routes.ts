import { Router } from "express";
import {
  createServiceController,
  getServiceByIdController,
  listServiceCountersController,
  listServicesController,
  updateServiceController,
  updateServiceStatusController,
} from "../controllers/service.controller.js";
import { requireAuthenticated } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validate.js";
import { serviceIdForCountersParamSchema } from "../validators/counter.validator.js";
import {
  createServiceSchema,
  serviceIdParamSchema,
  updateServiceSchema,
  updateServiceStatusSchema,
} from "../validators/service.validator.js";

const serviceRouter = Router();

serviceRouter.get("/", listServicesController);
serviceRouter.get(
  "/:serviceId/counters",
  validateRequest({ params: serviceIdForCountersParamSchema }),
  listServiceCountersController
);
serviceRouter.get(
  "/:id",
  validateRequest({ params: serviceIdParamSchema }),
  getServiceByIdController
);

serviceRouter.post(
  "/",
  requireAuthenticated,
  validateRequest({ body: createServiceSchema }),
  createServiceController
);
serviceRouter.patch(
  "/:id",
  requireAuthenticated,
  validateRequest({ params: serviceIdParamSchema, body: updateServiceSchema }),
  updateServiceController
);
serviceRouter.patch(
  "/:id/status",
  requireAuthenticated,
  validateRequest({ params: serviceIdParamSchema, body: updateServiceStatusSchema }),
  updateServiceStatusController
);

export default serviceRouter;
