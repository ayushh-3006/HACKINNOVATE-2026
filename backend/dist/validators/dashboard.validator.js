"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recentTokensQuerySchema = exports.dashboardDateRangeQuerySchema = void 0;
const zod_1 = require("zod");
const queueDate_js_1 = require("../utils/queueDate.js");
const istDateField = zod_1.z
    .string()
    .trim()
    .refine((val) => (0, queueDate_js_1.isValidCalendarDate)(val), {
    message: "Date must be a valid YYYY-MM-DD calendar date",
});
exports.dashboardDateRangeQuerySchema = zod_1.z
    .object({
    from: istDateField.optional(),
    to: istDateField.optional(),
})
    .transform((data, ctx) => {
    const today = (0, queueDate_js_1.getIndiaQueueDateString)();
    const from = data.from ?? data.to ?? today;
    const to = data.to ?? (data.from && data.from > today ? data.from : today);
    if (from > to) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ["from"],
            message: "from date cannot be later than to date",
        });
        return zod_1.z.NEVER;
    }
    return { from, to };
});
exports.recentTokensQuerySchema = zod_1.z.object({
    page: zod_1.z.coerce
        .number()
        .int("Page must be an integer")
        .min(1, "Page must be at least 1")
        .default(1),
    limit: zod_1.z.coerce
        .number()
        .int("Limit must be an integer")
        .min(1, "Limit must be at least 1")
        .max(50, "Limit cannot exceed 50")
        .default(10),
    status: zod_1.z.enum(["WAITING", "CALLED", "COMPLETED", "SKIPPED", "CANCELLED"]).optional(),
    counterId: zod_1.z.string().trim().uuid("Invalid counter ID").optional(),
    serviceId: zod_1.z.string().trim().uuid("Invalid service ID").optional(),
});
