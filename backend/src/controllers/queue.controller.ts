import type { NextFunction, Request, Response } from "express";
import { getAuthenticatedClerkUserId } from "../middleware/auth.js";
import * as queueService from "../services/queue.service.js";

export async function callNextTokenController(
  req: Request<{ counterId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const clerkUserId = getAuthenticatedClerkUserId(req);
    const token = await queueService.callNextToken(req.params.counterId, clerkUserId);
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
    const queue = await queueService.getCounterQueue(req.params.counterId);
    res.status(200).json({ success: true, data: queue });
  } catch (err) {
    next(err);
  }
}
