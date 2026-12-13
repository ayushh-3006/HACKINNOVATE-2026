"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateServiceStatusSchema = exports.updateServiceSchema = exports.createServiceSchema = exports.organizationFilterQuerySchema = exports.serviceIdParamSchema = void 0;
const zod_1 = require("zod");
exports.serviceIdParamSchema = zod_1.z.object({
    id: zod_1.z.string().trim().uuid("Invalid service ID"),
});
exports.organizationFilterQuerySchema = zod_1.z.object({
    organizationId: zod_1.z.string().trim().uuid("Invalid organization ID").optional(),
    orgSlug: zod_1.z.string().trim().min(1).max(120).optional(),
});
exports.createServiceSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1, "Service name is required").max(120, "Service name is too long"),
    description: zod_1.z.string().trim().max(500, "Description is too long").nullable().optional(),
    estimatedServiceMinutes: zod_1.z
        .number()
        .int("Estimated service minutes must be an integer")
        .positive("Estimated service minutes must be a positive integer"),
});
exports.updateServiceSchema = zod_1.z
    .object({
    name: zod_1.z
        .string()
        .trim()
        .min(1, "Service name cannot be empty")
        .max(120, "Service name is too long")
        .optional(),
    description: zod_1.z.string().trim().max(500, "Description is too long").nullable().optional(),
    estimatedServiceMinutes: zod_1.z
        .number()
        .int("Estimated service minutes must be an integer")
        .positive("Estimated service minutes must be a positive integer")
        .optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
});
exports.updateServiceStatusSchema = zod_1.z.object({
    isActive: zod_1.z.boolean(),
});
