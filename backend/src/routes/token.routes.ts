import { Router } from "express";
import {
  completeTokenController,
  createTokenController,
  getTokenByIdController,
  getTokenHistoryController,
  skipTokenController,
} from "../controllers/token.controller.js";
import { requireStaff } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validate.js";
import { organizationFilterQuerySchema } from "../validators/service.validator.js";
import { createTokenSchema, tokenIdParamSchema } from "../validators/token.validator.js";

const tokenRouter = Router();

tokenRouter.post(
  "/",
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
