import { Router } from "express";
import {
  createStaffController,
  getMyStaffProfileController,
  listStaffController,
  updateStaffController,
} from "../controllers/staff.controller.js";
import { requireAdmin, requireStaff } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validate.js";
import {
  createStaffSchema,
  staffIdParamSchema,
  updateStaffSchema,
} from "../validators/staff.validator.js";

const staffRouter = Router();

staffRouter.get("/me", requireStaff, getMyStaffProfileController);

staffRouter.get("/", requireStaff, requireAdmin, listStaffController);
staffRouter.post(
  "/",
  requireStaff,
  requireAdmin,
  validateRequest({ body: createStaffSchema }),
  createStaffController
);
staffRouter.patch(
  "/:id",
  requireStaff,
  requireAdmin,
  validateRequest({ params: staffIdParamSchema, body: updateStaffSchema }),
  updateStaffController
);

export default staffRouter;
