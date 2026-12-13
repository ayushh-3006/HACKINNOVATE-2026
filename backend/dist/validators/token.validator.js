"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTokenSchema = exports.cancelTokenBodySchema = exports.tokenIdParamSchema = void 0;
exports.normalizeIndianPhoneDigits = normalizeIndianPhoneDigits;
const zod_1 = require("zod");
const INDIAN_PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;
function normalizeIndianPhoneDigits(phone) {
    return phone.trim().replace(/[\s-]/g, "").slice(-10);
}
exports.tokenIdParamSchema = zod_1.z.object({
    id: zod_1.z.string().trim().uuid("Invalid token ID"),
});
exports.cancelTokenBodySchema = zod_1.z
    .object({
    customerPhone: zod_1.z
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
exports.createTokenSchema = zod_1.z.object({
    organizationId: zod_1.z.string().trim().uuid("Invalid organization ID").optional(),
    customerName: zod_1.z
        .string()
        .trim()
        .min(1, "Customer name is required")
        .max(120, "Customer name is too long"),
    customerPhone: zod_1.z
        .string()
        .trim()
        .transform((val) => val.replace(/[\s-]/g, ""))
        .refine((val) => INDIAN_PHONE_REGEX.test(val), {
        message: "Customer phone must be a valid Indian mobile number",
    }),
    serviceId: zod_1.z.string().trim().uuid("Invalid service ID"),
    counterId: zod_1.z.string().trim().uuid("Invalid counter ID"),
});
