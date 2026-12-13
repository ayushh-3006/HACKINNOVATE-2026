"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notFoundHandler = notFoundHandler;
function notFoundHandler(req, res) {
    const message = `Route ${req.method} ${req.originalUrl} not found`;
    res.status(404).json({
        success: false,
        message,
        error: {
            code: "NOT_FOUND",
            message,
        },
    });
}
