import { z } from "zod";

export const counterIdParamSchema = z.object({
  id: z.string().trim().uuid("Invalid counter ID"),
});

export const serviceIdForCountersParamSchema = z.object({
  serviceId: z.string().trim().uuid("Invalid service ID"),
});

export const createCounterSchema = z.object({
  name: z.string().trim().min(1, "Counter name is required").max(120, "Counter name is too long"),
  counterNumber: z
    .number()
    .int("Counter number must be an integer")
    .positive("Counter number must be a positive integer"),
  serviceId: z.string().trim().uuid("Invalid service ID"),
  assignedStaffId: z.string().trim().uuid("Invalid staff ID").nullable().optional(),
  averageServiceMinutes: z
    .number()
    .int("Average service minutes must be an integer")
    .positive("Average service minutes must be a positive integer")
    .optional(),
});

export const updateCounterSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Counter name cannot be empty")
      .max(120, "Counter name is too long")
      .optional(),
    counterNumber: z
      .number()
      .int("Counter number must be an integer")
      .positive("Counter number must be a positive integer")
      .optional(),
    serviceId: z.string().trim().uuid("Invalid service ID").optional(),
    assignedStaffId: z.string().trim().uuid("Invalid staff ID").nullable().optional(),
    averageServiceMinutes: z
      .number()
      .int("Average service minutes must be an integer")
      .positive("Average service minutes must be a positive integer")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const updateCounterStatusSchema = z.object({
  isActive: z.boolean(),
});

export const assignStaffSchema = z.object({
  assignedStaffId: z.string().trim().uuid("Invalid staff ID").nullable(),
});

export type CreateCounterInput = z.infer<typeof createCounterSchema>;
export type UpdateCounterInput = z.infer<typeof updateCounterSchema>;
