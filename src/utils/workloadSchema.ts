
import { z } from "zod";

export const workloadSchema = z.object({
  requests: z.number().int().nonnegative(),

  inputTokens: z.number().int().nonnegative(),

  outputTokens: z.number().int().nonnegative(),

  taskType: z.string().min(1),

  quality: z.enum(["High", "Medium", "Basic"]),

  repeatedPrefix: z.number().min(0).max(100),

  batchableShare: z.number().min(0).max(100),
});

export type ValidatedWorkload = z.infer<
  typeof workloadSchema
>;
