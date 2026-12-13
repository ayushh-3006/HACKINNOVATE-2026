"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateStaffSchema = exports.createStaffSchema = exports.staffIdParamSchema = void 0;
const zod_1 = require("zod");
exports.staffIdParamSchema = zod_1.z.object({
    id: zod_1.z.string().trim().uuid("Invalid staff ID"),
});
exports.createStaffSchema = zod_1.z.object({
    clerkUserId: zod_1.z
        .string()
        .trim()
        .min(1, "Clerk user ID cannot be empty")
        .max(200, "Clerk user ID is too long")
        .nullable()
        .optional(),
    name: zod_1.z.string().trim().min(1, "Staff name is required").max(120, "Staff name is too long"),
    email: zod_1.z.string().trim().email("Valid email address is required").max(200),
    role: zod_1.z.enum(["ADMIN", "STAFF"]),
    isActive: zod_1.z.boolean().optional(),
});
exports.updateStaffSchema = zod_1.z
    .object({
    name: zod_1.z
        .string()
        .trim()
        .min(1, "Staff name cannot be empty")
        .max(120, "Staff name is too long")
        .optional(),
    email: zod_1.z.string().trim().email("Valid email address is required").max(200).optional(),
    role: zod_1.z.enum(["ADMIN", "STAFF"]).optional(),
    isActive: zod_1.z.boolean().optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
});
