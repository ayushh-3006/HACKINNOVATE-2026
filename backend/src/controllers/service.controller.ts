import type { NextFunction, Request, Response } from "express";
import * as serviceService from "../services/service.service.js";
import * as counterService from "../services/counter.service.js";
import { AppError } from "../utils/AppError.js";
import type {
  CreateServiceInput,
  OrganizationFilterQuery,
  UpdateServiceInput,
} from "../validators/service.validator.js";

export async function listServicesController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = (res.locals.validatedQuery as OrganizationFilterQuery | undefined) ?? undefined;
    const services = await serviceService.listActiveServices(query);
    res.status(200).json({ success: true, data: services });
  } catch (err) {
    next(err);
  }
}

export async function getServiceByIdController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = (res.locals.validatedQuery as OrganizationFilterQuery | undefined) ?? undefined;
    const service = await serviceService.getServiceById(req.params.id, query);
    res.status(200).json({ success: true, data: service });
  } catch (err) {
    next(err);
  }
}

export async function listServiceCountersController(
  req: Request<{ serviceId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = (res.locals.validatedQuery as OrganizationFilterQuery | undefined) ?? undefined;
    const counters = await counterService.listCountersByService(req.params.serviceId, query);
    res.status(200).json({ success: true, data: counters });
  } catch (err) {
    next(err);
  }
}

export async function createServiceController(
  req: Request<unknown, unknown, CreateServiceInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const service = await serviceService.createService(req.staff.organizationId, req.body);
    res.status(201).json({ success: true, data: service });
  } catch (err) {
    next(err);
  }
}

export async function updateServiceController(
  req: Request<{ id: string }, unknown, UpdateServiceInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const service = await serviceService.updateService(
      req.params.id,
      req.staff.organizationId,
      req.body
    );
    res.status(200).json({ success: true, data: service });
  } catch (err) {
    next(err);
  }
}

export async function updateServiceStatusController(
  req: Request<{ id: string }, unknown, { isActive: boolean }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const service = await serviceService.updateServiceStatus(
      req.params.id,
      req.staff.organizationId,
      req.body.isActive
    );
    res.status(200).json({ success: true, data: service });
  } catch (err) {
    next(err);
  }
}
