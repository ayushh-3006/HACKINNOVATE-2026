"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateOrganizationSchema = exports.registerOrganizationSchema = exports.listOrganizationsQuerySchema = exports.organizationIdentifierParamSchema = exports.BUSINESS_TYPES = void 0;
const zod_1 = require("zod");
const phone_js_1 = require("../utils/phone.js");
exports.BUSINESS_TYPES = [
    "HOSPITAL",
    "CLINIC",
    "SALON",
    "PARLOUR",
    "BANK",
    "GOVERNMENT",
    "OTHER",
];
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const indianMobileSchema = zod_1.z.string().transform((val, ctx) => {
    const parsed = (0, phone_js_1.parseIndianMobile)(val);
    if (!parsed) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: phone_js_1.INDIAN_MOBILE_ERROR,
        });
        return zod_1.z.NEVER;
    }
    return parsed;
});
exports.organizationIdentifierParamSchema = zod_1.z.object({
    id: zod_1.z.string().trim().min(1, "Organization identifier is required").max(120),
});
exports.listOrganizationsQuerySchema = zod_1.z.object({
    businessType: zod_1.z.enum(exports.BUSINESS_TYPES).optional(),
    search: zod_1.z.string().trim().max(120).optional(),
});
exports.registerOrganizationSchema = zod_1.z.object({
    name: zod_1.z
        .string()
        .trim()
        .min(2, "Organization name must be at least 2 characters")
        .max(120, "Organization name is too long"),
    slug: zod_1.z
        .string()
        .trim()
        .toLowerCase()
        .min(2, "Organization slug must be at least 2 characters")
        .max(80, "Organization slug is too long")
        .refine((val) => SLUG_REGEX.test(val), {
        message: "Slug can only contain lowercase letters, numbers, and hyphens",
    })
        .optional(),
    businessType: zod_1.z.enum(exports.BUSINESS_TYPES),
    ownerName: zod_1.z
        .string()
        .trim()
        .min(2, "Owner name must be at least 2 characters")
        .max(120, "Owner name is too long"),
    businessEmail: zod_1.z
        .string()
        .trim()
        .toLowerCase()
        .email("Valid business email is required")
        .max(200),
    contactPhone: indianMobileSchema,
    address: zod_1.z
        .string()
        .trim()
        .max(300, "Address is too long")
        .nullable()
        .optional(),
});
exports.updateOrganizationSchema = zod_1.z
    .object({
    name: zod_1.z
        .string()
        .trim()
        .min(2, "Organization name must be at least 2 characters")
        .max(120, "Organization name is too long")
        .optional(),
    businessType: zod_1.z.enum(exports.BUSINESS_TYPES).optional(),
    ownerName: zod_1.z
        .string()
        .trim()
        .min(2, "Owner name must be at least 2 characters")
        .max(120, "Owner name is too long")
        .optional(),
    businessEmail: zod_1.z
        .string()
        .trim()
        .toLowerCase()
        .email("Valid business email is required")
        .max(200)
        .optional(),
    contactPhone: indianMobileSchema.optional(),
    address: zod_1.z
        .string()
        .trim()
        .max(300, "Address is too long")
        .nullable()
        .optional(),
})
    .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
});
