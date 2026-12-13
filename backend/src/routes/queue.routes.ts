import { Router } from "express";
import { getCounterQueueController } from "../controllers/queue.controller.js";
import { validateRequest } from "../middleware/validate.js";
import { counterIdQueueParamSchema } from "../validators/queue.validator.js";
import { organizationFilterQuerySchema } from "../validators/service.validator.js";

const queueRouter = Router();

queueRouter.get(
  "/:counterId",
  validateRequest({
    params: counterIdQueueParamSchema,
    query: organizationFilterQuerySchema,
  }),
  getCounterQueueController
);

export default queueRouter;
