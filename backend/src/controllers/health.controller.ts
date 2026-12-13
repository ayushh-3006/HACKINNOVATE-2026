import type { NextFunction, Request, Response } from "express";
import { getHealthStatus } from "../services/health.service.js";

export async function healthCheckController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const report = await getHealthStatus();
    res.status(report.httpStatus).json(report.body);
  } catch (err) {
    next(err);
  }
}
