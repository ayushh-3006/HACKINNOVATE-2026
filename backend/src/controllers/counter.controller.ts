import type { NextFunction, Request, Response } from "express";
import * as counterService from "../services/counter.service.js";
import type { CreateCounterInput, UpdateCounterInput } from "../validators/counter.validator.js";

export async function listCountersController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const counters = await counterService.listActiveCounters();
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
    const counter = await counterService.getCounterById(req.params.id);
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
    const counter = await counterService.createCounter(req.body);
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
    const counter = await counterService.updateCounter(req.params.id, req.body);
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
    const counter = await counterService.updateCounterStatus(req.params.id, req.body.isActive);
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
    const counter = await counterService.assignCounterStaff(
      req.params.id,
      req.body.assignedStaffId
    );
    res.status(200).json({ success: true, data: counter });
  } catch (err) {
    next(err);
  }
}
