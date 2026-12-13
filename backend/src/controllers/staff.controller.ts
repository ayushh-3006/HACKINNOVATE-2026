import type { NextFunction, Request, Response } from "express";
import * as staffService from "../services/staff.service.js";
import { AppError } from "../utils/AppError.js";
import type { CreateStaffInput, UpdateStaffInput } from "../validators/staff.validator.js";

export function getMyStaffProfileController(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    res.status(200).json({ success: true, data: req.staff });
  } catch (err) {
    next(err);
  }
}

export async function listStaffController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const staff = await staffService.listStaff(req.staff.organizationId);
    res.status(200).json({ success: true, data: staff });
  } catch (err) {
    next(err);
  }
}

export async function createStaffController(
  req: Request<unknown, unknown, CreateStaffInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const staff = await staffService.createStaff(req.staff.organizationId, req.body);
    res.status(201).json({ success: true, data: staff });
  } catch (err) {
    next(err);
  }
}

export async function updateStaffController(
  req: Request<{ id: string }, unknown, UpdateStaffInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const staff = await staffService.updateStaff(
      req.params.id,
      req.staff.organizationId,
      req.body,
      req.staff.id
    );
    res.status(200).json({ success: true, data: staff });
  } catch (err) {
    next(err);
  }
}
