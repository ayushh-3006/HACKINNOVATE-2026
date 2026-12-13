import { Router } from "express";
import {
  completeTokenController,
  createTokenController,
  getTokenByIdController,
  skipTokenController,
} from "../controllers/token.controller.js";
import { requireAuthenticated } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validate.js";
import { createTokenSchema, tokenIdParamSchema } from "../validators/token.validator.js";

const tokenRouter = Router();

tokenRouter.post(
  "/",
  validateRequest({ body: createTokenSchema }),
  createTokenController
);

tokenRouter.get(
  "/:id",
  validateRequest({ params: tokenIdParamSchema }),
  getTokenByIdController
);

tokenRouter.post(
  "/:id/complete",
  requireAuthenticated,
  validateRequest({ params: tokenIdParamSchema }),
  completeTokenController
);

tokenRouter.post(
  "/:id/skip",
  requireAuthenticated,
  validateRequest({ params: tokenIdParamSchema }),
  skipTokenController
);

export default tokenRouter;
