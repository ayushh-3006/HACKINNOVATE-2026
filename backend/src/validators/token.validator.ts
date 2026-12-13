import { z } from "zod";
import { INDIAN_MOBILE_ERROR, parseIndianMobile } from "../utils/phone.js";

export function normalizeIndianPhoneDigits(phone: string): string {
  return phone.trim().replace(/[\s-]/g, "").slice(-10);
}

export const tokenIdParamSchema = z.object({
  id: z.string().trim().uuid("Invalid token ID"),
});

export const cancelTokenBodySchema = z
  .object({
    customerPhone: z
      .string()
      .transform((val, ctx) => {
        const parsed = parseIndianMobile(val);
        if (!parsed) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: INDIAN_MOBILE_ERROR,
          });
          return z.NEVER;
        }
        return parsed;
      })
      .optional(),
  })
  .optional()
  .transform((data) => data ?? {});

export const createTokenSchema = z.object({
  organizationId: z.string().trim().uuid("Invalid organization ID").optional(),
  customerName: z
    .string()
    .trim()
    .min(1, "Customer name is required")
    .max(120, "Customer name is too long"),
  customerPhone: z.string().transform((val, ctx) => {
    const parsed = parseIndianMobile(val);
    if (!parsed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: INDIAN_MOBILE_ERROR,
      });
      return z.NEVER;
    }
    return parsed;
  }),
  serviceId: z.string().trim().uuid("Invalid service ID"),
  counterId: z.string().trim().uuid("Invalid counter ID"),
});

export type CreateTokenInput = z.infer<typeof createTokenSchema>;
export type CancelTokenInput = z.infer<typeof cancelTokenBodySchema>;
