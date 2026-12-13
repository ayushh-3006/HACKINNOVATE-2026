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

export function parseCorsOrigins(rawOrigins: string, nodeEnv: string): string[] {
  const validOrigins: string[] = [];

  for (const part of rawOrigins.split(",")) {
    const trimmed = part.trim().replace(/\/+$/, "");
    if (!trimmed) continue;

    if (trimmed === "*") {
      console.warn(
        "[CORS] Ignoring wildcard '*' origin because credentialed CORS requests do not allow wildcards."
      );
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
    } catch {
      console.warn(`[CORS] Ignoring malformed origin entry: ${trimmed}`);
    }
  }

  if (nodeEnv === "development" && !validOrigins.includes("http://localhost:3000")) {
    validOrigins.push("http://localhost:3000");
  }

  return validOrigins;
}

export const allowedOrigins = parseCorsOrigins(env.CORS_ORIGIN, env.NODE_ENV);

if (env.NODE_ENV === "production" && allowedOrigins.length === 0) {
  console.warn(
    "[CORS] Warning: CORS_ORIGIN resolved to no valid origins in production; browser requests will be rejected."
  );
}

if (!env.CLERK_PUBLISHABLE_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
  console.warn(
    "[Auth] Warning: CLERK_PUBLISHABLE_KEY is missing in backend env while NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is set. Backend expects CLERK_PUBLISHABLE_KEY."
  );
}
