import { z } from "zod";

export const BUSINESS_TYPES = [
  "HOSPITAL",
  "CLINIC",
  "SALON",
  "PARLOUR",
  "BANK",
  "GOVERNMENT",
  "OTHER",
] as const;

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PHONE_REGEX = /^\+?\d{7,15}$/;

export const organizationIdentifierParamSchema = z.object({
  id: z.string().trim().min(1, "Organization identifier is required").max(120),
});

export const listOrganizationsQuerySchema = z.object({
  businessType: z.enum(BUSINESS_TYPES).optional(),
  search: z.string().trim().max(120).optional(),
});

export const registerOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(120, "Organization name is too long"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Organization slug must be at least 2 characters")
    .max(80, "Organization slug is too long")
    .refine((val) => SLUG_REGEX.test(val), {
      message: "Slug can only contain lowercase letters, numbers, and hyphens",
    })
    .optional(),
  businessType: z.enum(BUSINESS_TYPES),
  ownerName: z
    .string()
    .trim()
    .min(2, "Owner name must be at least 2 characters")
    .max(120, "Owner name is too long"),
  businessEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Valid business email is required")
    .max(200),
  contactPhone: z
    .string()
    .trim()
    .transform((val) => val.replace(/[\s()-]/g, ""))
    .refine((val) => PHONE_REGEX.test(val), {
      message: "Contact phone must be a valid 7 to 15 digit phone number",
    }),
  address: z
    .string()
    .trim()
    .max(300, "Address is too long")
    .nullable()
    .optional(),
});

export const updateOrganizationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Organization name must be at least 2 characters")
      .max(120, "Organization name is too long")
      .optional(),
    businessType: z.enum(BUSINESS_TYPES).optional(),
    ownerName: z
      .string()
      .trim()
      .min(2, "Owner name must be at least 2 characters")
      .max(120, "Owner name is too long")
      .optional(),
    businessEmail: z
      .string()
      .trim()
      .toLowerCase()
      .email("Valid business email is required")
      .max(200)
      .optional(),
    contactPhone: z
      .string()
      .trim()
      .transform((val) => val.replace(/[\s()-]/g, ""))
      .refine((val) => PHONE_REGEX.test(val), {
        message: "Contact phone must be a valid 7 to 15 digit phone number",
      })
      .optional(),
    address: z
      .string()
      .trim()
      .max(300, "Address is too long")
      .nullable()
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type ListOrganizationsQuery = z.infer<typeof listOrganizationsQuerySchema>;
export type RegisterOrganizationInput = z.infer<typeof registerOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
