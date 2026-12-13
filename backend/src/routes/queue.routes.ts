import { Router } from "express";
import { getCounterQueueController } from "../controllers/queue.controller.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { validateRequest } from "../middleware/validate.js";
import { counterIdQueueParamSchema } from "../validators/queue.validator.js";
import { organizationFilterQuerySchema } from "../validators/service.validator.js";

const queueRouter = Router();

const publicQueueReadRateLimiter = createRateLimiter({
  keyPrefix: "queue-read",
  windowMs: 60 * 1000,
  maxRequests: 180,
  message: "Too many live queue refresh requests right now. Please wait a moment and try again.",
});

queueRouter.get(
  "/:counterId",
  publicQueueReadRateLimiter,
  validateRequest({
    params: counterIdQueueParamSchema,
    query: organizationFilterQuerySchema,
  }),
  getCounterQueueController
);

export default queueRouter;
