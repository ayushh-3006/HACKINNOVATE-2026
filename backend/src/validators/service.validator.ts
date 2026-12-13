import { z } from "zod";

export const serviceIdParamSchema = z.object({
  id: z.string().trim().uuid("Invalid service ID"),
});

export const organizationFilterQuerySchema = z.object({
  organizationId: z.string().trim().uuid("Invalid organization ID").optional(),
  orgSlug: z.string().trim().min(1).max(120).optional(),
});

export const createServiceSchema = z.object({
  name: z.string().trim().min(1, "Service name is required").max(120, "Service name is too long"),
  description: z.string().trim().max(500, "Description is too long").nullable().optional(),
  estimatedServiceMinutes: z
    .number()
    .int("Estimated service minutes must be an integer")
    .positive("Estimated service minutes must be a positive integer"),
});

export const updateServiceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Service name cannot be empty")
      .max(120, "Service name is too long")
      .optional(),
    description: z.string().trim().max(500, "Description is too long").nullable().optional(),
    estimatedServiceMinutes: z
      .number()
      .int("Estimated service minutes must be an integer")
      .positive("Estimated service minutes must be a positive integer")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const updateServiceStatusSchema = z.object({
  isActive: z.boolean(),
});

export type OrganizationFilterQuery = z.infer<typeof organizationFilterQuerySchema>;
export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
