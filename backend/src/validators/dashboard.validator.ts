import { z } from "zod";
import { getIndiaQueueDateString, isValidCalendarDate } from "../utils/queueDate.js";

const istDateField = z
  .string()
  .trim()
  .refine((val) => isValidCalendarDate(val), {
    message: "Date must be a valid YYYY-MM-DD calendar date",
  });

export const dashboardDateRangeQuerySchema = z
  .object({
    from: istDateField.optional(),
    to: istDateField.optional(),
  })
  .transform((data, ctx) => {
    const today = getIndiaQueueDateString();
    const from = data.from ?? data.to ?? today;
    const to = data.to ?? (data.from && data.from > today ? data.from : today);

    if (from > to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["from"],
        message: "from date cannot be later than to date",
      });
      return z.NEVER;
    }

    return { from, to };
  });

export const recentTokensQuerySchema = z.object({
  page: z.coerce
    .number()
    .int("Page must be an integer")
    .min(1, "Page must be at least 1")
    .default(1),
  limit: z.coerce
    .number()
    .int("Limit must be an integer")
    .min(1, "Limit must be at least 1")
    .max(50, "Limit cannot exceed 50")
    .default(10),
  status: z.enum(["WAITING", "CALLED", "COMPLETED", "SKIPPED", "CANCELLED"]).optional(),
  counterId: z.string().trim().uuid("Invalid counter ID").optional(),
  serviceId: z.string().trim().uuid("Invalid service ID").optional(),
});

export type DashboardDateRangeQuery = z.infer<typeof dashboardDateRangeQuerySchema>;
export type RecentTokensQuery = z.infer<typeof recentTokensQuerySchema>;
