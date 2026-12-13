"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRateLimiter = createRateLimiter;
const AppError_js_1 = require("../utils/AppError.js");
function createRateLimiter(options) {
    const { windowMs, maxRequests, message = "Too many requests. Please try again later.", keyPrefix = "rl", keyGenerator, maxEntries = 10_000, } = options;
    const buckets = new Map();
    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [key, bucket] of buckets.entries()) {
            if (bucket.resetAt <= now) {
                buckets.delete(key);
            }
        }
    }, Math.max(windowMs, 60_000));
    cleanupTimer.unref();
    return (req, res, next) => {
        const now = Date.now();
        const rawKey = keyGenerator ? keyGenerator(req) : req.ip || req.socket.remoteAddress || "unknown";
        const key = `${keyPrefix}:${rawKey}`;
        const existing = buckets.get(key);
        if (!existing || existing.resetAt <= now) {
            if (buckets.size >= maxEntries) {
                for (const [entryKey, entryBucket] of buckets.entries()) {
                    if (entryBucket.resetAt <= now) {
                        buckets.delete(entryKey);
                    }
                    if (buckets.size < maxEntries)
                        break;
                }
                if (buckets.size >= maxEntries) {
                    const oldestKey = buckets.keys().next().value;
                    if (oldestKey !== undefined) {
                        buckets.delete(oldestKey);
                    }
                }
            }
            const resetAt = now + windowMs;
            buckets.set(key, { count: 1, resetAt });
            const remaining = Math.max(0, maxRequests - 1);
            const resetSeconds = Math.max(1, Math.ceil(windowMs / 1000));
            res.setHeader("RateLimit-Limit", String(maxRequests));
            res.setHeader("RateLimit-Remaining", String(remaining));
            res.setHeader("RateLimit-Reset", String(resetSeconds));
            res.setHeader("X-RateLimit-Limit", String(maxRequests));
            res.setHeader("X-RateLimit-Remaining", String(remaining));
            next();
            return;
        }
        const resetSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
        if (existing.count >= maxRequests) {
            res.setHeader("Retry-After", String(resetSeconds));
            res.setHeader("RateLimit-Limit", String(maxRequests));
            res.setHeader("RateLimit-Remaining", "0");
            res.setHeader("RateLimit-Reset", String(resetSeconds));
            res.setHeader("X-RateLimit-Limit", String(maxRequests));
            res.setHeader("X-RateLimit-Remaining", "0");
            next(new AppError_js_1.AppError(message, 429, "RATE_LIMIT_EXCEEDED"));
            return;
        }
        existing.count += 1;
        const remaining = Math.max(0, maxRequests - existing.count);
        res.setHeader("RateLimit-Limit", String(maxRequests));
        res.setHeader("RateLimit-Remaining", String(remaining));
        res.setHeader("RateLimit-Reset", String(resetSeconds));
        res.setHeader("X-RateLimit-Limit", String(maxRequests));
        res.setHeader("X-RateLimit-Remaining", String(remaining));
        next();
    };
}
