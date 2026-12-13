import { z } from "zod";

export const counterIdQueueParamSchema = z.object({
  counterId: z.string().trim().uuid("Invalid counter ID"),
});
