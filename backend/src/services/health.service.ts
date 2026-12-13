import { checkDatabaseConnection } from "../config/database.js";

export interface HealthReport {
  httpStatus: number;
  body: {
    success: boolean;
    status: "ok" | "degraded";
    application: "QueueFlow";
    database: {
      status: "connected" | "disconnected";
      error?: string;
    };
    timestamp: string;
  };
}

export async function getHealthStatus(): Promise<HealthReport> {
  const db = await checkDatabaseConnection();

  return {
    httpStatus: db.connected ? 200 : 503,
    body: {
      success: db.connected,
      status: db.connected ? "ok" : "degraded",
      application: "QueueFlow",
      database: {
        status: db.connected ? "connected" : "disconnected",
        ...(db.error ? { error: db.error } : {}),
      },
      timestamp: new Date().toISOString(),
    },
  };
}
