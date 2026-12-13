import { z } from "zod";

export const staffIdParamSchema = z.object({
  id: z.string().trim().uuid("Invalid staff ID"),
});

export const createStaffSchema = z.object({
  clerkUserId: z
    .string()
    .trim()
    .min(1, "Clerk user ID cannot be empty")
    .max(200, "Clerk user ID is too long")
    .nullable()
    .optional(),
  name: z.string().trim().min(1, "Staff name is required").max(120, "Staff name is too long"),
  email: z.string().trim().email("Valid email address is required").max(200),
  role: z.enum(["ADMIN", "STAFF"]),
  isActive: z.boolean().optional(),
});

export const updateStaffSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Staff name cannot be empty")
      .max(120, "Staff name is too long")
      .optional(),
    email: z.string().trim().email("Valid email address is required").max(200).optional(),
    role: z.enum(["ADMIN", "STAFF"]).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
