import { Router } from "express";
import { getCounterQueueController } from "../controllers/queue.controller.js";
import { validateRequest } from "../middleware/validate.js";
import { counterIdQueueParamSchema } from "../validators/queue.validator.js";

const queueRouter = Router();

queueRouter.get(
  "/:counterId",
  validateRequest({ params: counterIdQueueParamSchema }),
  getCounterQueueController
);

export default queueRouter;
