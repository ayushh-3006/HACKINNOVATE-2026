import { z } from "zod";

const INDIAN_PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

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
      .trim()
      .transform((val) => val.replace(/[\s-]/g, ""))
      .refine((val) => INDIAN_PHONE_REGEX.test(val), {
        message: "Customer phone must be a valid Indian mobile number",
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
  customerPhone: z
    .string()
    .trim()
    .transform((val) => val.replace(/[\s-]/g, ""))
    .refine((val) => INDIAN_PHONE_REGEX.test(val), {
      message: "Customer phone must be a valid Indian mobile number",
    }),
  serviceId: z.string().trim().uuid("Invalid service ID"),
  counterId: z.string().trim().uuid("Invalid counter ID"),
});

export type CreateTokenInput = z.infer<typeof createTokenSchema>;
export type CancelTokenInput = z.infer<typeof cancelTokenBodySchema>;
