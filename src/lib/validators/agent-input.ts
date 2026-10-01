import { z } from "zod";

export const baseAgentInputSchema = z.object({
  athleteId: z.string().uuid(),
});

export type BaseAgentInput = z.infer<typeof baseAgentInputSchema>;
