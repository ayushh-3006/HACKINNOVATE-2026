import type { NextFunction, Request, Response } from "express";
import { getAuthenticatedClerkUserId } from "../middleware/auth.js";
import * as queueService from "../services/queue.service.js";
import * as tokenService from "../services/token.service.js";
import type { CreateTokenInput } from "../validators/token.validator.js";

export async function createTokenController(
  req: Request<unknown, unknown, CreateTokenInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = await tokenService.bookToken(req.body);
    res.status(201).json({ success: true, data: token });
  } catch (err) {
    next(err);
  }
}

export async function getTokenByIdController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = await tokenService.getPublicTokenById(req.params.id);
    res.status(200).json({ success: true, data: token });
  } catch (err) {
    next(err);
  }
}

export async function completeTokenController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const clerkUserId = getAuthenticatedClerkUserId(req);
    const token = await queueService.completeToken(req.params.id, clerkUserId);
    res.status(200).json({ success: true, data: token });
  } catch (err) {
    next(err);
  }
}

export async function skipTokenController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const clerkUserId = getAuthenticatedClerkUserId(req);
    const token = await queueService.skipToken(req.params.id, clerkUserId);
    res.status(200).json({ success: true, data: token });
  } catch (err) {
    next(err);
  }
}
