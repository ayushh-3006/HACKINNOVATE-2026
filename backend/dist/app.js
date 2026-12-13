"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const env_js_1 = require("./config/env.js");
const index_js_1 = __importDefault(require("./routes/index.js"));
const auth_js_1 = require("./middleware/auth.js");
const notFound_js_1 = require("./middleware/notFound.js");
const errorHandler_js_1 = require("./middleware/errorHandler.js");
const AppError_js_1 = require("./utils/AppError.js");
const app = (0, express_1.default)();
app.set("trust proxy", 1);
app.use((0, helmet_1.default)());
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        const normalizedOrigin = origin?.trim().replace(/\/+$/, "");
        if (!normalizedOrigin || (normalizedOrigin !== "*" && env_js_1.allowedOrigins.includes(normalizedOrigin))) {
            callback(null, true);
            return;
        }
        callback(new AppError_js_1.AppError(`Origin ${origin} is not allowed by CORS`, 403, "CORS_NOT_ALLOWED"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express_1.default.json({ limit: "1mb" }));
app.use(auth_js_1.attachClerkAuth);
app.use("/api", index_js_1.default);
app.use(notFound_js_1.notFoundHandler);
app.use(errorHandler_js_1.errorHandler);
exports.default = app;
