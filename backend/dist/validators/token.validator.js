"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTokenSchema = exports.tokenIdParamSchema = void 0;
const zod_1 = require("zod");
const phone_js_1 = require("../utils/phone.js");
exports.tokenIdParamSchema = zod_1.z.object({
    id: zod_1.z.string().trim().uuid("Invalid token ID"),
});
exports.createTokenSchema = zod_1.z.object({
    organizationId: zod_1.z.string().trim().uuid("Invalid organization ID").optional(),
    customerName: zod_1.z
        .string()
        .trim()
        .min(1, "Customer name is required")
        .max(120, "Customer name is too long"),
    customerPhone: zod_1.z.string().transform((val, ctx) => {
        const parsed = (0, phone_js_1.parseIndianMobile)(val);
        if (!parsed) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                message: phone_js_1.INDIAN_MOBILE_ERROR,
            });
            return zod_1.z.NEVER;
        }
        return parsed;
    }),
    serviceId: zod_1.z.string().trim().uuid("Invalid service ID"),
    counterId: zod_1.z.string().trim().uuid("Invalid counter ID"),
});
