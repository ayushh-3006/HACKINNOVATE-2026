import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown
): void {
  res.status(statusCode).json({
    success: false,
    message,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  void _next;

  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.length > 0 ? `${firstIssue.path.join(".")}: ` : ""}${firstIssue.message}`
      : "Request validation failed";
    sendError(res, 400, "VALIDATION_ERROR", message, err.flatten());
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      sendError(res, 409, "CONFLICT", "A record with this unique value already exists");
      return;
    }
    if (err.code === "P2025") {
      sendError(res, 404, "NOT_FOUND", "Requested record was not found");
      return;
    }
    if (err.code === "P2003") {
      sendError(res, 400, "INVALID_REFERENCE", "Referenced record does not exist");
      return;
    }
    console.error("[PrismaKnownError]", err.code);
    sendError(res, 500, "DATABASE_ERROR", "Database operation failed");
    return;
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    sendError(res, 400, "DATABASE_VALIDATION_ERROR", "Invalid database query parameters");
    return;
  }

  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientUnknownRequestError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    console.error("[PrismaError]", err.name);
    sendError(res, 500, "DATABASE_ERROR", "Database operation failed");
    return;
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    sendError(res, 400, "INVALID_JSON", "Malformed JSON request body");
    return;
  }

  const message =
    env.NODE_ENV === "production"
      ? "Internal server error"
      : err instanceof Error
        ? err.message
        : "Internal server error";

  console.error("[UnhandledError]", err);
  sendError(res, 500, "INTERNAL_ERROR", message);
}
