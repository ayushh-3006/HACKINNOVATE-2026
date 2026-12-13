import type { NextFunction, Request, Response } from "express";
import * as dashboardService from "../services/dashboard.service.js";
import type {
  DashboardDateRangeQuery,
  RecentTokensQuery,
} from "../validators/dashboard.validator.js";

export async function getDashboardOverviewController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = res.locals.validatedQuery as DashboardDateRangeQuery;
    const overview = await dashboardService.getDashboardOverview(query);
    res.status(200).json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardCountersController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = res.locals.validatedQuery as DashboardDateRangeQuery;
    const counters = await dashboardService.getDashboardCounters(query);
    res.status(200).json({ success: true, data: counters });
  } catch (err) {
    next(err);
  }
}

export async function getRecentTokensController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = res.locals.validatedQuery as RecentTokensQuery;
    const recent = await dashboardService.getRecentTokens(query);
    res.status(200).json({ success: true, data: recent });
  } catch (err) {
    next(err);
  }
}
