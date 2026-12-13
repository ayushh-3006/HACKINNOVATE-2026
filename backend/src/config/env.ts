import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().trim().default("http://localhost:3000"),
  DATABASE_URL: z.string().trim().optional(),
  DIRECT_URL: z.string().trim().optional(),
  CLERK_PUBLISHABLE_KEY: z.string().trim().optional(),
  CLERK_SECRET_KEY: z.string().trim().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

const configuredOrigins = env.CORS_ORIGIN.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const allowedOrigins =
  env.NODE_ENV === "development" && !configuredOrigins.includes("http://localhost:3000")
    ? [...configuredOrigins, "http://localhost:3000"]
    : configuredOrigins;
