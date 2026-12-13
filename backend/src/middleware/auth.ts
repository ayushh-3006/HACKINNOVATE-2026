import type { NextFunction, Request, RequestHandler, Response } from "express";
import { clerkMiddleware, getAuth } from "@clerk/express";
import type { StaffRole } from "@prisma/client";
import { getPrismaClient } from "../config/database.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

export interface AuthenticatedStaff {
  id: string;
  clerkUserId: string;
  name: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      staff?: AuthenticatedStaff;
    }
  }
}

const isClerkEnvPresent = Boolean(env.CLERK_SECRET_KEY && env.CLERK_PUBLISHABLE_KEY);

const clerkExpressMiddleware = isClerkEnvPresent
  ? clerkMiddleware({
      secretKey: env.CLERK_SECRET_KEY,
      publishableKey: env.CLERK_PUBLISHABLE_KEY,
    })
  : (_req: Request, _res: Response, next: NextFunction) => {
      next();
    };

export const authAdapter = {
  isConfigured(): boolean {
    return Boolean(env.CLERK_SECRET_KEY && env.CLERK_PUBLISHABLE_KEY);
  },
  getUserId(req: Request): string | null {
    try {
      return getAuth(req).userId ?? null;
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
    const prisma = getPrismaClient();
    const staff = await prisma.staff.findUnique({
      where: { clerkUserId },
      select: {
        id: true,
        clerkUserId: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!staff) {
      next(
        new AppError(
          "Authenticated user is not registered as staff",
          403,
          "STAFF_NOT_REGISTERED"
        )
      );
      return;
    }

    if (!staff.isActive) {
      next(new AppError("Staff account is inactive", 403, "STAFF_INACTIVE"));
      return;
    }

    req.staff = staff;
    next();
  } catch (err) {
    next(err);
  }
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
