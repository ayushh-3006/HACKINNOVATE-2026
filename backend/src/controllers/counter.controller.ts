import type { NextFunction, Request, Response } from "express";
import * as counterService from "../services/counter.service.js";
import { AppError } from "../utils/AppError.js";
import type { CreateCounterInput, UpdateCounterInput } from "../validators/counter.validator.js";
import type { OrganizationFilterQuery } from "../validators/service.validator.js";

export async function listCountersController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = (res.locals.validatedQuery as OrganizationFilterQuery | undefined) ?? undefined;
    const counters = await counterService.listActiveCounters(query);
    res.status(200).json({ success: true, data: counters });
  } catch (err) {
    next(err);
  }
}

export async function getCounterByIdController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = (res.locals.validatedQuery as OrganizationFilterQuery | undefined) ?? undefined;
    const counter = await counterService.getCounterById(req.params.id, query);
    res.status(200).json({ success: true, data: counter });
  } catch (err) {
    next(err);
  }
}

export async function createCounterController(
  req: Request<unknown, unknown, CreateCounterInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const counter = await counterService.createCounter(req.staff.organizationId, req.body);
    res.status(201).json({ success: true, data: counter });
  } catch (err) {
    next(err);
  }
}

export async function updateCounterController(
  req: Request<{ id: string }, unknown, UpdateCounterInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const counter = await counterService.updateCounter(
      req.params.id,
      req.staff.organizationId,
      req.body
    );
    res.status(200).json({ success: true, data: counter });
  } catch (err) {
    next(err);
  }
}

export async function updateCounterStatusController(
  req: Request<{ id: string }, unknown, { isActive: boolean }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const counter = await counterService.updateCounterStatus(
      req.params.id,
      req.staff.organizationId,
      req.body.isActive
    );
    res.status(200).json({ success: true, data: counter });
  } catch (err) {
    next(err);
  }
}

export async function assignCounterStaffController(
  req: Request<{ id: string }, unknown, { assignedStaffId: string | null }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const counter = await counterService.assignCounterStaff(
      req.params.id,
      req.staff.organizationId,
      req.body.assignedStaffId
    );
    res.status(200).json({ success: true, data: counter });
  } catch (err) {
    next(err);
  }
}
