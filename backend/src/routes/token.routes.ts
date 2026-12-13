import { Router } from "express";
import {
  cancelTokenController,
  completeTokenController,
  createTokenController,
  getTokenByIdController,
  getTokenHistoryController,
  skipTokenController,
} from "../controllers/token.controller.js";
import { attachOptionalStaffForCancel, requireStaff } from "../middleware/auth.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { validateRequest } from "../middleware/validate.js";
import { organizationFilterQuerySchema } from "../validators/service.validator.js";
import {
  cancelTokenBodySchema,
  createTokenSchema,
  tokenIdParamSchema,
} from "../validators/token.validator.js";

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

const tokenCancelRateLimiter = createRateLimiter({
  keyPrefix: "token-cancel",
  windowMs: 10 * 60 * 1000,
  maxRequests: 15,
  message: "Too many token cancellation attempts. Please wait a few minutes and try again.",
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

tokenRouter.post(
  "/:id/cancel",
  tokenCancelRateLimiter,
  validateRequest({ params: tokenIdParamSchema, body: cancelTokenBodySchema }),
  attachOptionalStaffForCancel,
  cancelTokenController
);

export default tokenRouter;
