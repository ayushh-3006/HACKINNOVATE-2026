import type { NextFunction, Request, Response } from "express";
import { authAdapter } from "../middleware/auth.js";
import * as counterService from "../services/counter.service.js";
import * as organizationService from "../services/organization.service.js";
import * as serviceService from "../services/service.service.js";
import { AppError } from "../utils/AppError.js";
import type {
  ListOrganizationsQuery,
  RegisterOrganizationInput,
  UpdateOrganizationInput,
} from "../validators/organization.validator.js";

export async function listOrganizationsController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = (res.locals.validatedQuery as ListOrganizationsQuery | undefined) ?? {};
    const organizations = await organizationService.listPublicOrganizations(query);
    res.status(200).json({ success: true, data: organizations });
  } catch (err) {
    next(err);
  }
}

export async function getOrganizationController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organization = await organizationService.getPublicOrganization(req.params.id);
    res.status(200).json({ success: true, data: organization });
  } catch (err) {
    next(err);
  }
}

export async function listOrganizationServicesController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organization = await organizationService.getPublicOrganization(req.params.id);
    const services = await serviceService.listActiveServices({ organizationId: organization.id });
    res.status(200).json({ success: true, data: services });
  } catch (err) {
    next(err);
  }
}

export async function listOrganizationCountersController(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const organization = await organizationService.getPublicOrganization(req.params.id);
    const counters = await counterService.listActiveCounters({ organizationId: organization.id });
    res.status(200).json({ success: true, data: counters });
  } catch (err) {
    next(err);
  }
}

export async function registerOrganizationController(
  req: Request<Record<string, string>, unknown, RegisterOrganizationInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const clerkUserId = authAdapter.getUserId(req);
    if (!clerkUserId) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const result = await organizationService.registerOrganization(clerkUserId, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function getMyOrganizationController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const organization = await organizationService.getMyOrganization(req.staff.organizationId);
    res.status(200).json({ success: true, data: organization });
  } catch (err) {
    next(err);
  }
}

export async function updateMyOrganizationController(
  req: Request<unknown, unknown, UpdateOrganizationInput>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.staff) {
      throw new AppError("Staff authentication required", 403, "STAFF_NOT_REGISTERED");
    }
    const organization = await organizationService.updateMyOrganization(
      req.staff.organizationId,
      req.body
    );
    res.status(200).json({ success: true, data: organization });
  } catch (err) {
    next(err);
  }
}
