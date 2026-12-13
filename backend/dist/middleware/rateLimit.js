"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRateLimiter = createRateLimiter;
const AppError_js_1 = require("../utils/AppError.js");
function createRateLimiter(options) {
    const buckets = new Map();
    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [key, bucket] of buckets.entries()) {
            if (bucket.resetAt <= now) {
                buckets.delete(key);
            }
        }
    }, Math.max(options.windowMs, 60_000));
    cleanupTimer.unref();
    return (req, res, next) => {
        const now = Date.now();
        const key = options.keyGenerator ? options.keyGenerator(req) : req.ip || "unknown";
        const existing = buckets.get(key);
        if (!existing || existing.resetAt <= now) {
            const resetAt = now + options.windowMs;
            buckets.set(key, { count: 1, resetAt });
            res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
            res.setHeader("X-RateLimit-Remaining", String(Math.max(0, options.maxRequests - 1)));
            next();
            return;
        }
        if (existing.count >= options.maxRequests) {
            const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
            res.setHeader("Retry-After", String(retryAfterSeconds));
            res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
            res.setHeader("X-RateLimit-Remaining", "0");
            next(new AppError_js_1.AppError(options.message ?? "Too many requests. Please try again later.", 429, "RATE_LIMIT_EXCEEDED"));
            return;
        }
        existing.count += 1;
        res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
        res.setHeader("X-RateLimit-Remaining", String(Math.max(0, options.maxRequests - existing.count)));
        next();
    };
}
