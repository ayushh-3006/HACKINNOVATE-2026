import { Router } from "express";
import {
  getDashboardCountersController,
  getDashboardOverviewController,
  getRecentTokensController,
} from "../controllers/dashboard.controller.js";
import { requireStaff } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validate.js";
import {
  dashboardDateRangeQuerySchema,
  recentTokensQuerySchema,
} from "../validators/dashboard.validator.js";

const dashboardRouter = Router();

dashboardRouter.use(requireStaff);

dashboardRouter.get(
  "/overview",
  validateRequest({ query: dashboardDateRangeQuerySchema }),
  getDashboardOverviewController
);

dashboardRouter.get(
  "/counters",
  validateRequest({ query: dashboardDateRangeQuerySchema }),
  getDashboardCountersController
);

dashboardRouter.get(
  "/recent-tokens",
  validateRequest({ query: recentTokensQuerySchema }),
  getRecentTokensController
);

export default dashboardRouter;
