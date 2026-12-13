import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import express from "express";
import { parseCorsOrigins } from "../src/config/env.js";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { createRateLimiter } from "../src/middleware/rateLimit.js";

describe("QueueFlow Security Unit Tests (Rate Limiter & CORS Origin Parser)", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = express();
    app.set("trust proxy", 1);

    const limiter = createRateLimiter({
      keyPrefix: "unit-token",
      windowMs: 1000,
      maxRequests: 2,
      message: "Rate limit exceeded",
    });

    app.post("/limited", limiter, (_req, res) => {
      res.status(200).json({ success: true });
    });

    app.use(errorHandler);

    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Failed to bind unit test HTTP server");
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("allows requests within window, isolates by client IP, and returns 429 on abuse", async () => {
    const res1 = await fetch(`${baseUrl}/limited`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.10" },
    });
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get("ratelimit-limit"), "2");
    assert.equal(res1.headers.get("ratelimit-remaining"), "1");

    const res2 = await fetch(`${baseUrl}/limited`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.10" },
    });
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get("ratelimit-remaining"), "0");

    const res3 = await fetch(`${baseUrl}/limited`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.10" },
    });
    assert.equal(res3.status, 429);
    assert.ok(res3.headers.get("retry-after"));
    const body = (await res3.json()) as {
      success: boolean;
      error?: { code?: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error?.code, "RATE_LIMIT_EXCEEDED");

    const otherIp = await fetch(`${baseUrl}/limited`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.20" },
    });
    assert.equal(otherIp.status, 200);
  });

  it("normalizes CORS origins, rejects wildcards and malformed URLs, and keeps localhost in development", () => {
    assert.deepEqual(
      parseCorsOrigins("https://queueflow.vercel.app/, *, not-a-url, ftp://bad.host", "production"),
      ["https://queueflow.vercel.app"]
    );

    assert.deepEqual(
      parseCorsOrigins("https://queueflow.vercel.app", "development"),
      ["https://queueflow.vercel.app", "http://localhost:3000"]
    );

    assert.deepEqual(parseCorsOrigins("*", "production"), []);
  });
});
