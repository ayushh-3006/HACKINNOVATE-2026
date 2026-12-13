"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachClerkAuth = attachClerkAuth;
exports.requireAuthenticated = requireAuthenticated;
exports.getAuthenticatedClerkUserId = getAuthenticatedClerkUserId;
const express_1 = require("@clerk/express");
const env_js_1 = require("../config/env.js");
const AppError_js_1 = require("../utils/AppError.js");
const isClerkConfigured = Boolean(env_js_1.env.CLERK_SECRET_KEY && env_js_1.env.CLERK_PUBLISHABLE_KEY);
const clerkExpressMiddleware = isClerkConfigured
    ? (0, express_1.clerkMiddleware)({
        secretKey: env_js_1.env.CLERK_SECRET_KEY,
        publishableKey: env_js_1.env.CLERK_PUBLISHABLE_KEY,
    })
    : (_req, _res, next) => {
        next();
    };
function attachClerkAuth(req, res, next) {
    clerkExpressMiddleware(req, res, next);
}
function requireAuthenticated(req, _res, next) {
    if (!isClerkConfigured) {
        next(new AppError_js_1.AppError("Authentication service is not configured", 503, "AUTH_NOT_CONFIGURED"));
        return;
    }
    const { userId } = (0, express_1.getAuth)(req);
    if (!userId) {
        next(new AppError_js_1.AppError("Authentication required", 401, "UNAUTHORIZED"));
        return;
    }
    next();
}
function getAuthenticatedClerkUserId(req) {
    if (!isClerkConfigured) {
        return null;
    }
    try {
        return (0, express_1.getAuth)(req).userId ?? null;
    }
    catch {
        return null;
    }
}
