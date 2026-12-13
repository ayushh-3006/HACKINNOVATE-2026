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
import { requireAuthenticated } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validate.js";
import {
  assignStaffSchema,
  counterIdParamSchema,
  createCounterSchema,
  updateCounterSchema,
  updateCounterStatusSchema,
} from "../validators/counter.validator.js";
import { counterIdQueueParamSchema } from "../validators/queue.validator.js";

const counterRouter = Router();

counterRouter.get("/", listCountersController);
counterRouter.get(
  "/:id",
  validateRequest({ params: counterIdParamSchema }),
  getCounterByIdController
);

counterRouter.post(
  "/",
  requireAuthenticated,
  validateRequest({ body: createCounterSchema }),
  createCounterController
);
counterRouter.post(
  "/:counterId/call-next",
  requireAuthenticated,
  validateRequest({ params: counterIdQueueParamSchema }),
  callNextTokenController
);
counterRouter.patch(
  "/:id",
  requireAuthenticated,
  validateRequest({ params: counterIdParamSchema, body: updateCounterSchema }),
  updateCounterController
);
counterRouter.patch(
  "/:id/status",
  requireAuthenticated,
  validateRequest({ params: counterIdParamSchema, body: updateCounterStatusSchema }),
  updateCounterStatusController
);
counterRouter.patch(
  "/:id/assign-staff",
  requireAuthenticated,
  validateRequest({ params: counterIdParamSchema, body: assignStaffSchema }),
  assignCounterStaffController
);

export default counterRouter;
