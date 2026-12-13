"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.allowedOrigins = exports.env = void 0;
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
const configuredOrigins = exports.env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
const devLocalOrigins = ["http://localhost:3000", "http://127.0.0.1:3000"];
exports.allowedOrigins = exports.env.NODE_ENV === "development"
    ? Array.from(new Set([...configuredOrigins, ...devLocalOrigins]))
    : configuredOrigins;
