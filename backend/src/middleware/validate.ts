import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

export interface RequestSchema {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validateRequest(schema: RequestSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (schema.body) {
        req.body = schema.body.parse(req.body ?? {});
      }
      if (schema.query) {
        res.locals.validatedQuery = schema.query.parse(req.query);
      }
      if (schema.params) {
        req.params = schema.params.parse(req.params) as Request["params"];
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
