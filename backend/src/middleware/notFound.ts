import type { Request, Response } from "express";

export function notFoundHandler(req: Request, res: Response): void {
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
