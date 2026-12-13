import type { NextFunction, Request, RequestHandler, Response } from "express";
import { clerkClient, clerkMiddleware, getAuth } from "@clerk/express";
import type { BusinessType, StaffRole } from "@prisma/client";
import { getPrismaClient } from "../config/database.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

export interface AuthenticatedOrganization {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  isActive: boolean;
}

export interface AuthenticatedStaff {
  id: string;
  organizationId: string;
  clerkUserId: string | null;
  name: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
  organization: AuthenticatedOrganization;
}

declare global {
  namespace Express {
    interface Request {
      staff?: AuthenticatedStaff;
    }
  }
}

function isValidClerkPublishableKey(key?: string): boolean {
  const trimmed = key?.trim() ?? "";
  return (
    Boolean(trimmed) &&
    !trimmed.includes("your_publishable_key") &&
    !trimmed.includes("placeholder") &&
    (trimmed.startsWith("pk_test_") || trimmed.startsWith("pk_live_"))
  );
}

function isValidClerkSecretKey(key?: string): boolean {
  const trimmed = key?.trim() ?? "";
  return (
    Boolean(trimmed) &&
    !trimmed.includes("your_secret_key") &&
    !trimmed.includes("placeholder") &&
    (trimmed.startsWith("sk_test_") || trimmed.startsWith("sk_live_"))
  );
}

const isClerkEnvPresent =
  isValidClerkPublishableKey(env.CLERK_PUBLISHABLE_KEY) &&
  isValidClerkSecretKey(env.CLERK_SECRET_KEY);

const clerkExpressMiddleware = isClerkEnvPresent
  ? clerkMiddleware({
      secretKey: env.CLERK_SECRET_KEY,
      publishableKey: env.CLERK_PUBLISHABLE_KEY,
    })
  : (_req: Request, _res: Response, next: NextFunction) => {
      next();
    };

const AUTH_STAFF_SELECT = {
  id: true,
  organizationId: true,
  clerkUserId: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  organization: {
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      isActive: true,
    },
  },
} as const;

export const authAdapter = {
  isConfigured(): boolean {
    return (
      isValidClerkPublishableKey(env.CLERK_PUBLISHABLE_KEY) &&
      isValidClerkSecretKey(env.CLERK_SECRET_KEY)
    );
  },
  getUserId(req: Request): string | null {
    try {
      return getAuth(req).userId ?? null;
    } catch {
      return null;
    }
  },
  async getVerifiedEmail(clerkUserId: string): Promise<string | null> {
    if (!this.isConfigured()) {
      return null;
    }
    try {
      const user = await clerkClient.users.getUser(clerkUserId);
      const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId);
      if (primary?.verification?.status === "verified" && primary.emailAddress) {
        return primary.emailAddress.trim().toLowerCase();
      }
      const anyVerified = user.emailAddresses.find(
        (e) => e.verification?.status === "verified" && Boolean(e.emailAddress)
      );
      return anyVerified ? anyVerified.emailAddress.trim().toLowerCase() : null;
    } catch {
      return null;
    }
  },
};

export function attachClerkAuth(req: Request, res: Response, next: NextFunction): void {
  clerkExpressMiddleware(req, res, next);
}

export function requireAuthenticated(req: Request, _res: Response, next: NextFunction): void {
  if (!authAdapter.isConfigured()) {
    next(new AppError("Authentication service is not configured", 503, "AUTH_NOT_CONFIGURED"));
    return;
  }

  const userId = authAdapter.getUserId(req);
  if (!userId) {
    next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
    return;
  }

  next();
}

async function resolveStaffByClerkUserId(clerkUserId: string): Promise<AuthenticatedStaff> {
  const prisma = getPrismaClient();
  let staff = await prisma.staff.findUnique({
    where: { clerkUserId },
    select: AUTH_STAFF_SELECT,
  });

  // If not yet bound by clerkUserId, safely claim an existing unclaimed staff record
  // whose email matches the user's verified Clerk email.
  if (!staff) {
    const verifiedEmail = await authAdapter.getVerifiedEmail(clerkUserId);
    if (verifiedEmail) {
      const pendingMatches = await prisma.staff.findMany({
        where: { email: verifiedEmail, clerkUserId: null },
        select: AUTH_STAFF_SELECT,
        take: 2,
      });

      if (pendingMatches.length === 1) {
        const pending = pendingMatches[0];
        if (!pending.isActive) {
          throw new AppError("Staff account is inactive", 403, "STAFF_INACTIVE");
        }
        if (!pending.organization.isActive) {
          throw new AppError("Organization is currently inactive", 403, "ORGANIZATION_INACTIVE");
        }

        await prisma.staff.updateMany({
          where: { id: pending.id, clerkUserId: null },
          data: { clerkUserId },
        });

        staff = await prisma.staff.findUnique({
          where: { clerkUserId },
          select: AUTH_STAFF_SELECT,
        });
      }
    }
  }

  if (!staff) {
    throw new AppError(
      "Authenticated user is not registered as staff",
      403,
      "STAFF_NOT_REGISTERED"
    );
  }

  if (!staff.isActive) {
    throw new AppError("Staff account is inactive", 403, "STAFF_INACTIVE");
  }

  if (!staff.organization.isActive) {
    throw new AppError("Organization is currently inactive", 403, "ORGANIZATION_INACTIVE");
  }

  return staff;
}

export async function requireStaff(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  if (!authAdapter.isConfigured()) {
    next(new AppError("Authentication service is not configured", 503, "AUTH_NOT_CONFIGURED"));
    return;
  }

  const clerkUserId = authAdapter.getUserId(req);
  if (!clerkUserId) {
    next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
    return;
  }

  try {
    req.staff = await resolveStaffByClerkUserId(clerkUserId);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Resolves staff identity when a request targets an endpoint shared by staff and customers.
 * If customerPhone is omitted and Clerk auth/Authorization is present, enforces requireStaff.
 */
export async function attachOptionalStaffForCancel(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const hasCustomerPhone =
    typeof req.body === "object" &&
    req.body !== null &&
    typeof (req.body as { customerPhone?: unknown }).customerPhone === "string" &&
    (req.body as { customerPhone: string }).customerPhone.trim().length > 0;

  if (hasCustomerPhone) {
    next();
    return;
  }

  const hasBearer =
    typeof req.headers.authorization === "string" &&
    req.headers.authorization.trim().length > 0;
  const clerkUserId = authAdapter.getUserId(req);

  if (hasBearer || clerkUserId) {
    await requireStaff(req, res, next);
    return;
  }

  next();
}

export function requireRoles(...allowedRoles: StaffRole[]): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const checkRole = () => {
      if (!req.staff) {
        next(
          new AppError(
            "Authenticated user is not registered as staff",
            403,
            "STAFF_NOT_REGISTERED"
          )
        );
        return;
      }

      if (!allowedRoles.includes(req.staff.role)) {
        next(
          new AppError(
            "You do not have permission to perform this action",
            403,
            "FORBIDDEN"
          )
        );
        return;
      }

      next();
    };

    if (req.staff) {
      checkRole();
      return;
    }

    void requireStaff(req, res, (err?: unknown) => {
      if (err) {
        next(err);
        return;
      }
      checkRole();
    });
  };
}

export const requireAdmin = requireRoles("ADMIN");
