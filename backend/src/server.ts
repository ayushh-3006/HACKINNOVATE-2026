import app from "./app.js";
import { env } from "./config/env.js";
import { disconnectDatabase } from "./config/database.js";

const server = app.listen(env.PORT, () => {
  console.log(`QueueFlow API running on port ${env.PORT}`);
});

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`Received ${signal}. Shutting down QueueFlow API...`);

  const forceExitTimer = setTimeout(() => {
    console.error("Forced shutdown after timeout.");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  server.close(async (closeErr) => {
    try {
      await disconnectDatabase();
      if (closeErr) {
        console.error("Error closing HTTP server:", closeErr);
        process.exit(1);
      }
      process.exit(0);
    } catch (dbErr) {
      console.error("Error disconnecting database:", dbErr);
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});