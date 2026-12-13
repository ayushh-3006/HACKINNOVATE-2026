import type { NextFunction, Request, Response } from "express";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

const isClerkConfigured = Boolean(env.CLERK_SECRET_KEY && env.CLERK_PUBLISHABLE_KEY);

const clerkExpressMiddleware = isClerkConfigured
  ? clerkMiddleware({
      secretKey: env.CLERK_SECRET_KEY,
      publishableKey: env.CLERK_PUBLISHABLE_KEY,
    })
  : (_req: Request, _res: Response, next: NextFunction) => {
      next();
    };

export function attachClerkAuth(req: Request, res: Response, next: NextFunction): void {
  clerkExpressMiddleware(req, res, next);
}

export function requireAuthenticated(req: Request, _res: Response, next: NextFunction): void {
  if (!isClerkConfigured) {
    next(new AppError("Authentication service is not configured", 503, "AUTH_NOT_CONFIGURED"));
    return;
  }

  const { userId } = getAuth(req);
  if (!userId) {
    next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
    return;
  }

  next();
}

export function getAuthenticatedClerkUserId(req: Request): string | null {
  if (!isClerkConfigured) {
    return null;
  }
  try {
    return getAuth(req).userId ?? null;
  } catch {
    return null;
  }
}
