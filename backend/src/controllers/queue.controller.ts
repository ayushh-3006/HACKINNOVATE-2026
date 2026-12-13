import type { NextFunction, Request, Response } from "express";
import * as queueService from "../services/queue.service.js";
import { AppError } from "../utils/AppError.js";
import type { OrganizationFilterQuery } from "../validators/service.validator.js";

export async function callNextTokenController(
  req: Request<{ counterId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const token = await queueService.callNextToken(req.params.counterId, req.staff);
    res.status(200).json({ success: true, data: token });
  } catch (err) {
    next(err);
  }
}

export async function getCounterQueueController(
  req: Request<{ counterId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filter = (res.locals.validatedQuery as OrganizationFilterQuery | undefined) ?? undefined;
    const queue = await queueService.getCounterQueue(req.params.counterId, { filter });
    res.status(200).json({ success: true, data: queue });
  } catch (err) {
    next(err);
  }
}
