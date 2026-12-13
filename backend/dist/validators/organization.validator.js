"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateOrganizationSchema = exports.registerOrganizationSchema = exports.listOrganizationsQuerySchema = exports.organizationIdentifierParamSchema = exports.BUSINESS_TYPES = void 0;
const zod_1 = require("zod");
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
const PHONE_REGEX = /^\+?\d{7,15}$/;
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
    contactPhone: zod_1.z
        .string()
        .trim()
        .transform((val) => val.replace(/[\s()-]/g, ""))
        .refine((val) => PHONE_REGEX.test(val), {
        message: "Contact phone must be a valid 7 to 15 digit phone number",
    }),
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
    contactPhone: zod_1.z
        .string()
        .trim()
        .transform((val) => val.replace(/[\s()-]/g, ""))
        .refine((val) => PHONE_REGEX.test(val), {
        message: "Contact phone must be a valid 7 to 15 digit phone number",
    })
        .optional(),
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
