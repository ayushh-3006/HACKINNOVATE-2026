"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.allowedOrigins = exports.env = void 0;
exports.parseCorsOrigins = parseCorsOrigins;
const dotenv_1 = __importDefault(require("dotenv"));
const zod_1 = require("zod");
dotenv_1.default.config();
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(["development", "test", "production"]).default("development"),
    PORT: zod_1.z.coerce.number().int().positive().default(5000),
    CORS_ORIGIN: zod_1.z.string().trim().default("http://localhost:3000"),
    DATABASE_URL: zod_1.z.string().trim().optional(),
    DIRECT_URL: zod_1.z.string().trim().optional(),
    CLERK_PUBLISHABLE_KEY: zod_1.z.string().trim().optional(),
    CLERK_SECRET_KEY: zod_1.z.string().trim().optional(),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
    process.exit(1);
}
exports.env = parsed.data;
function parseCorsOrigins(rawOrigins, nodeEnv) {
    const validOrigins = [];
    for (const part of rawOrigins.split(",")) {
        const trimmed = part.trim().replace(/\/+$/, "");
        if (!trimmed)
            continue;
        if (trimmed === "*") {
            console.warn("[CORS] Ignoring wildcard '*' origin because credentialed CORS requests do not allow wildcards.");
            continue;
        }
        try {
            const url = new URL(trimmed);
            if (url.protocol !== "http:" && url.protocol !== "https:") {
                console.warn(`[CORS] Ignoring non-HTTP origin: ${trimmed}`);
                continue;
            }
            if (!validOrigins.includes(url.origin)) {
                validOrigins.push(url.origin);
            }
        }
        catch {
            console.warn(`[CORS] Ignoring malformed origin entry: ${trimmed}`);
        }
    }
    if (nodeEnv === "development" && !validOrigins.includes("http://localhost:3000")) {
        validOrigins.push("http://localhost:3000");
    }
    return validOrigins;
}
exports.allowedOrigins = parseCorsOrigins(exports.env.CORS_ORIGIN, exports.env.NODE_ENV);
if (exports.env.NODE_ENV === "production" && exports.allowedOrigins.length === 0) {
    console.warn("[CORS] Warning: CORS_ORIGIN resolved to no valid origins in production; browser requests will be rejected.");
}
if (!exports.env.CLERK_PUBLISHABLE_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    console.warn("[Auth] Warning: CLERK_PUBLISHABLE_KEY is missing in backend env while NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is set. Backend expects CLERK_PUBLISHABLE_KEY.");
}
