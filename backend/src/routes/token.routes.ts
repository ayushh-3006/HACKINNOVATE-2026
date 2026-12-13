import { Router } from "express";
import {
  completeTokenController,
  createTokenController,
  getTokenByIdController,
  getTokenHistoryController,
  skipTokenController,
} from "../controllers/token.controller.js";
import { requireStaff } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { validateRequest } from "../middleware/validate.js";
import { organizationFilterQuerySchema } from "../validators/service.validator.js";
import { createTokenSchema, tokenIdParamSchema } from "../validators/token.validator.js";

const tokenRouter = Router();

const tokenBookingRateLimiter = createRateLimiter({
  keyPrefix: "token-create",
  windowMs: 10 * 60 * 1000,
  maxRequests: 25,
  message: "Too many token booking requests from this network. Please wait a few minutes and try again.",
});

const publicTokenReadRateLimiter = createRateLimiter({
  keyPrefix: "token-read",
  windowMs: 60 * 1000,
  maxRequests: 180,
  message: "Too many token status requests right now. Please slow down polling and try again.",
});

tokenRouter.post(
  "/",
  tokenBookingRateLimiter,
  validateRequest({ body: createTokenSchema }),
  createTokenController
);

tokenRouter.get(
  "/:id/history",
  requireStaff,
  validateRequest({ params: tokenIdParamSchema }),
  getTokenHistoryController
);

tokenRouter.get(
  "/:id",
  publicTokenReadRateLimiter,
  validateRequest({ params: tokenIdParamSchema, query: organizationFilterQuerySchema }),
  getTokenByIdController
);

tokenRouter.post(
  "/:id/complete",
  requireStaff,
  validateRequest({ params: tokenIdParamSchema }),
  completeTokenController
);

tokenRouter.post(
  "/:id/skip",
  requireStaff,
  validateRequest({ params: tokenIdParamSchema }),
  skipTokenController
);

export default tokenRouter;
