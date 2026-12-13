import express from "express";
import cors from "cors";
import helmet from "helmet";
import { allowedOrigins } from "./config/env.js";
import apiRouter from "./routes/index.js";
import { attachClerkAuth } from "./middleware/auth.js";
import { notFoundHandler } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { AppError } from "./utils/AppError.js";

const app = express();

app.set("trust proxy", 1);
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      const normalizedOrigin = origin?.trim().replace(/\/+$/, "");
      if (!normalizedOrigin || (normalizedOrigin !== "*" && allowedOrigins.includes(normalizedOrigin))) {
        callback(null, true);
        return;
      }
      callback(new AppError(`Origin ${origin} is not allowed by CORS`, 403, "CORS_NOT_ALLOWED"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(attachClerkAuth);

app.use("/api", apiRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
