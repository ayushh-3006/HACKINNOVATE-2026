"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAdmin = exports.authAdapter = void 0;
exports.attachClerkAuth = attachClerkAuth;
exports.requireAuthenticated = requireAuthenticated;
exports.requireStaff = requireStaff;
exports.attachOptionalStaffForCancel = attachOptionalStaffForCancel;
exports.requireRoles = requireRoles;
const express_1 = require("@clerk/express");
const database_js_1 = require("../config/database.js");
const env_js_1 = require("../config/env.js");
const AppError_js_1 = require("../utils/AppError.js");
function isValidClerkPublishableKey(key) {
    const trimmed = key?.trim() ?? "";
    return (Boolean(trimmed) &&
        !trimmed.includes("your_publishable_key") &&
        !trimmed.includes("placeholder") &&
        (trimmed.startsWith("pk_test_") || trimmed.startsWith("pk_live_")));
}
function isValidClerkSecretKey(key) {
    const trimmed = key?.trim() ?? "";
    return (Boolean(trimmed) &&
        !trimmed.includes("your_secret_key") &&
        !trimmed.includes("placeholder") &&
        (trimmed.startsWith("sk_test_") || trimmed.startsWith("sk_live_")));
}
const isClerkEnvPresent = isValidClerkPublishableKey(env_js_1.env.CLERK_PUBLISHABLE_KEY) &&
    isValidClerkSecretKey(env_js_1.env.CLERK_SECRET_KEY);
const clerkExpressMiddleware = isClerkEnvPresent
    ? (0, express_1.clerkMiddleware)({
        secretKey: env_js_1.env.CLERK_SECRET_KEY,
        publishableKey: env_js_1.env.CLERK_PUBLISHABLE_KEY,
    })
    : (_req, _res, next) => {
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
};
exports.authAdapter = {
    isConfigured() {
        return (isValidClerkPublishableKey(env_js_1.env.CLERK_PUBLISHABLE_KEY) &&
            isValidClerkSecretKey(env_js_1.env.CLERK_SECRET_KEY));
    },
    getUserId(req) {
        try {
            return (0, express_1.getAuth)(req).userId ?? null;
        }
        catch {
            return null;
        }
    },
    async getVerifiedEmail(clerkUserId) {
        if (!this.isConfigured()) {
            return null;
        }
        try {
            const user = await express_1.clerkClient.users.getUser(clerkUserId);
            const primary = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId);
            if (primary?.verification?.status === "verified" && primary.emailAddress) {
                return primary.emailAddress.trim().toLowerCase();
            }
            const anyVerified = user.emailAddresses.find((e) => e.verification?.status === "verified" && Boolean(e.emailAddress));
            return anyVerified ? anyVerified.emailAddress.trim().toLowerCase() : null;
        }
        catch {
            return null;
        }
    },
};
function attachClerkAuth(req, res, next) {
    clerkExpressMiddleware(req, res, next);
}
function requireAuthenticated(req, _res, next) {
    if (!exports.authAdapter.isConfigured()) {
        next(new AppError_js_1.AppError("Authentication service is not configured", 503, "AUTH_NOT_CONFIGURED"));
        return;
    }
    const userId = exports.authAdapter.getUserId(req);
    if (!userId) {
        next(new AppError_js_1.AppError("Authentication required", 401, "UNAUTHORIZED"));
        return;
    }
    next();
}
async function resolveStaffByClerkUserId(clerkUserId) {
    const prisma = (0, database_js_1.getPrismaClient)();
    let staff = await prisma.staff.findUnique({
        where: { clerkUserId },
        select: AUTH_STAFF_SELECT,
    });
    // If not yet bound by clerkUserId, safely claim an existing unclaimed staff record
    // whose email matches the user's verified Clerk email.
    if (!staff) {
        const verifiedEmail = await exports.authAdapter.getVerifiedEmail(clerkUserId);
        if (verifiedEmail) {
            const pendingMatches = await prisma.staff.findMany({
                where: { email: verifiedEmail, clerkUserId: null },
                select: AUTH_STAFF_SELECT,
                take: 2,
            });
            if (pendingMatches.length === 1) {
                const pending = pendingMatches[0];
                if (!pending.isActive) {
                    throw new AppError_js_1.AppError("Staff account is inactive", 403, "STAFF_INACTIVE");
                }
                if (!pending.organization.isActive) {
                    throw new AppError_js_1.AppError("Organization is currently inactive", 403, "ORGANIZATION_INACTIVE");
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
        throw new AppError_js_1.AppError("Authenticated user is not registered as staff", 403, "STAFF_NOT_REGISTERED");
    }
    if (!staff.isActive) {
        throw new AppError_js_1.AppError("Staff account is inactive", 403, "STAFF_INACTIVE");
    }
    if (!staff.organization.isActive) {
        throw new AppError_js_1.AppError("Organization is currently inactive", 403, "ORGANIZATION_INACTIVE");
    }
    return staff;
}
async function requireStaff(req, _res, next) {
    if (!exports.authAdapter.isConfigured()) {
        next(new AppError_js_1.AppError("Authentication service is not configured", 503, "AUTH_NOT_CONFIGURED"));
        return;
    }
    const clerkUserId = exports.authAdapter.getUserId(req);
    if (!clerkUserId) {
        next(new AppError_js_1.AppError("Authentication required", 401, "UNAUTHORIZED"));
        return;
    }
    try {
        req.staff = await resolveStaffByClerkUserId(clerkUserId);
        next();
    }
    catch (err) {
        next(err);
    }
}
/**
 * Resolves staff identity when a request targets an endpoint shared by staff and customers.
 * If customerPhone is omitted and Clerk auth/Authorization is present, enforces requireStaff.
 */
async function attachOptionalStaffForCancel(req, res, next) {
    const hasCustomerPhone = typeof req.body === "object" &&
        req.body !== null &&
        typeof req.body.customerPhone === "string" &&
        req.body.customerPhone.trim().length > 0;
    if (hasCustomerPhone) {
        next();
        return;
    }
    const hasBearer = typeof req.headers.authorization === "string" &&
        req.headers.authorization.trim().length > 0;
    const clerkUserId = exports.authAdapter.getUserId(req);
    if (hasBearer || clerkUserId) {
        await requireStaff(req, res, next);
        return;
    }
    next();
}
function requireRoles(...allowedRoles) {
    return (req, res, next) => {
        const checkRole = () => {
            if (!req.staff) {
                next(new AppError_js_1.AppError("Authenticated user is not registered as staff", 403, "STAFF_NOT_REGISTERED"));
                return;
            }
            if (!allowedRoles.includes(req.staff.role)) {
                next(new AppError_js_1.AppError("You do not have permission to perform this action", 403, "FORBIDDEN"));
                return;
            }
            next();
        };
        if (req.staff) {
            checkRole();
            return;
        }
        void requireStaff(req, res, (err) => {
            if (err) {
                next(err);
                return;
            }
            checkRole();
        });
    };
}
exports.requireAdmin = requireRoles("ADMIN");
