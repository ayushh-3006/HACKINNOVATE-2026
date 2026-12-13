"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = errorHandler;
const client_1 = require("@prisma/client");
const zod_1 = require("zod");
const env_js_1 = require("../config/env.js");
const AppError_js_1 = require("../utils/AppError.js");
function sendError(res, statusCode, code, message, details) {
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
function errorHandler(err, _req, res, _next) {
    void _next;
    if (err instanceof AppError_js_1.AppError) {
        sendError(res, err.statusCode, err.code, err.message, err.details);
        return;
    }
    if (err instanceof zod_1.ZodError) {
        const firstIssue = err.issues[0];
        const message = firstIssue
            ? `${firstIssue.path.length > 0 ? `${firstIssue.path.join(".")}: ` : ""}${firstIssue.message}`
            : "Request validation failed";
        sendError(res, 400, "VALIDATION_ERROR", message, err.flatten());
        return;
    }
    if (err instanceof client_1.Prisma.PrismaClientKnownRequestError) {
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
    if (err instanceof client_1.Prisma.PrismaClientValidationError) {
        sendError(res, 400, "DATABASE_VALIDATION_ERROR", "Invalid database query parameters");
        return;
    }
    if (err instanceof client_1.Prisma.PrismaClientInitializationError ||
        err instanceof client_1.Prisma.PrismaClientUnknownRequestError ||
        err instanceof client_1.Prisma.PrismaClientRustPanicError) {
        console.error("[PrismaError]", err.name);
        sendError(res, 500, "DATABASE_ERROR", "Database operation failed");
        return;
    }
    if (err instanceof SyntaxError &&
        "status" in err &&
        err.status === 400) {
        sendError(res, 400, "INVALID_JSON", "Malformed JSON request body");
        return;
    }
    const message = env_js_1.env.NODE_ENV === "production"
        ? "Internal server error"
        : err instanceof Error
            ? err.message
            : "Internal server error";
    console.error("[UnhandledError]", err);
    sendError(res, 500, "INTERNAL_ERROR", message);
}
