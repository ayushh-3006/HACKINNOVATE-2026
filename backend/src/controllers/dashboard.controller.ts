import type { NextFunction, Request, Response } from "express";
import * as dashboardService from "../services/dashboard.service.js";
import { AppError } from "../utils/AppError.js";
import type {
  DashboardDateRangeQuery,
  RecentTokensQuery,
} from "../validators/dashboard.validator.js";

export async function getDashboardOverviewController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const query = res.locals.validatedQuery as DashboardDateRangeQuery;
    const overview = await dashboardService.getDashboardOverview(
      req.staff.organizationId,
      query
    );
    res.status(200).json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardCountersController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const query = res.locals.validatedQuery as DashboardDateRangeQuery;
    const counters = await dashboardService.getDashboardCounters(
      req.staff.organizationId,
      query
    );
    res.status(200).json({ success: true, data: counters });
  } catch (err) {
    next(err);
  }
}

export async function getRecentTokensController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const query = res.locals.validatedQuery as RecentTokensQuery;
    const recent = await dashboardService.getRecentTokens(req.staff.organizationId, query);
    res.status(200).json({ success: true, data: recent });
  } catch (err) {
    next(err);
  }
}
