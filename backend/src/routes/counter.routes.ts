import { Router } from "express";
import {
  assignCounterStaffController,
  createCounterController,
  getCounterByIdController,
  listCountersController,
  updateCounterController,
  updateCounterStatusController,
} from "../controllers/counter.controller.js";
import { callNextTokenController } from "../controllers/queue.controller.js";
import { requireAdmin, requireStaff } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { validateRequest } from "../middleware/validate.js";
import {
  assignStaffSchema,
  counterIdParamSchema,
  createCounterSchema,
  updateCounterSchema,
  updateCounterStatusSchema,
} from "../validators/counter.validator.js";
import { counterIdQueueParamSchema } from "../validators/queue.validator.js";
import { organizationFilterQuerySchema } from "../validators/service.validator.js";

const counterRouter = Router();

const publicCounterReadRateLimiter = createRateLimiter({
  keyPrefix: "counter-read",
  windowMs: 60 * 1000,
  maxRequests: 180,
  message: "Too many counter lookup requests right now. Please wait a moment and try again.",
});

counterRouter.get(
  "/",
  publicCounterReadRateLimiter,
  validateRequest({ query: organizationFilterQuerySchema }),
  listCountersController
);
counterRouter.get(
  "/:id",
  publicCounterReadRateLimiter,
  validateRequest({ params: counterIdParamSchema, query: organizationFilterQuerySchema }),
  getCounterByIdController
);

counterRouter.post(
  "/",
  requireStaff,
  requireAdmin,
  validateRequest({ body: createCounterSchema }),
  createCounterController
);
counterRouter.post(
  "/:counterId/call-next",
  requireStaff,
  validateRequest({ params: counterIdQueueParamSchema }),
  callNextTokenController
);
counterRouter.patch(
  "/:id",
  requireStaff,
  requireAdmin,
  validateRequest({ params: counterIdParamSchema, body: updateCounterSchema }),
  updateCounterController
);
counterRouter.patch(
  "/:id/status",
  requireStaff,
  requireAdmin,
  validateRequest({ params: counterIdParamSchema, body: updateCounterStatusSchema }),
  updateCounterStatusController
);
counterRouter.patch(
  "/:id/assign-staff",
  requireStaff,
  requireAdmin,
  validateRequest({ params: counterIdParamSchema, body: assignStaffSchema }),
  assignCounterStaffController
);

export default counterRouter;
