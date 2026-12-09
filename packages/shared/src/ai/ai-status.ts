import * as z from 'zod';

/** Where the app asks whether the AI is set up on this instance. */
export const AI_STATUS_PATH = '/ai/status';

export const aiStatusSchema = z.object({
  /** Whether the instance has what it takes to call Claude; when not, the app shows no summary. */
  configured: z.boolean(),
});

export type AiStatus = z.infer<typeof aiStatusSchema>;
