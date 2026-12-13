"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assignStaffSchema = exports.updateCounterStatusSchema = exports.updateCounterSchema = exports.createCounterSchema = exports.serviceIdForCountersParamSchema = exports.counterIdParamSchema = void 0;
const zod_1 = require("zod");
exports.counterIdParamSchema = zod_1.z.object({
    id: zod_1.z.string().trim().uuid("Invalid counter ID"),
});
exports.serviceIdForCountersParamSchema = zod_1.z.object({
    serviceId: zod_1.z.string().trim().uuid("Invalid service ID"),
});
exports.createCounterSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1, "Counter name is required").max(120, "Counter name is too long"),
    counterNumber: zod_1.z
        .number()
        .int("Counter number must be an integer")
        .positive("Counter number must be a positive integer"),
    serviceId: zod_1.z.string().trim().uuid("Invalid service ID"),
    assignedStaffId: zod_1.z.string().trim().uuid("Invalid staff ID").nullable().optional(),
    averageServiceMinutes: zod_1.z
        .number()
        .int("Average service minutes must be an integer")
        .positive("Average service minutes must be a positive integer")
        .optional(),
});
exports.updateCounterSchema = zod_1.z
    .object({
    name: zod_1.z
        .string()
        .trim()
        .min(1, "Counter name cannot be empty")
        .max(120, "Counter name is too long")
        .optional(),
    counterNumber: zod_1.z
        .number()
        .int("Counter number must be an integer")
        .positive("Counter number must be a positive integer")
        .optional(),
    serviceId: zod_1.z.string().trim().uuid("Invalid service ID").optional(),
    assignedStaffId: zod_1.z.string().trim().uuid("Invalid staff ID").nullable().optional(),
    averageServiceMinutes: zod_1.z
        .number()
        .int("Average service minutes must be an integer")
        .positive("Average service minutes must be a positive integer")
        .optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
});
exports.updateCounterStatusSchema = zod_1.z.object({
    isActive: zod_1.z.boolean(),
});
exports.assignStaffSchema = zod_1.z.object({
    assignedStaffId: zod_1.z.string().trim().uuid("Invalid staff ID").nullable(),
});
