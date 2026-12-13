import type { NextFunction, Request, Response } from "express";
import * as queueService from "../services/queue.service.js";
import * as tokenService from "../services/token.service.js";
import { AppError } from "../utils/AppError.js";
import type { OrganizationFilterQuery } from "../validators/service.validator.js";
import type { CancelTokenInput, CreateTokenInput } from "../validators/token.validator.js";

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
    const query = (res.locals.validatedQuery as OrganizationFilterQuery | undefined) ?? undefined;
    const token = await tokenService.getPublicTokenById(req.params.id, query);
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
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const token = await queueService.completeToken(req.params.id, req.staff);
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
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const token = await queueService.skipToken(req.params.id, req.staff);
    res.status(200).json({ success: true, data: token });
  } catch (err) {
    next(err);
  }
}

export async function cancelTokenController(
  req: Request<{ id: string }, unknown, CancelTokenInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = await queueService.cancelToken(req.params.id, {
      actor: req.staff,
      customerPhone: req.body?.customerPhone,
    });
    res.status(200).json({ success: true, data: token });
  } catch (err) {
    next(err);
  }
}

export async function getTokenHistoryController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const history = await tokenService.getTokenHistory(req.params.id, req.staff.organizationId);
    res.status(200).json({ success: true, data: history });
  } catch (err) {
    next(err);
  }
}
