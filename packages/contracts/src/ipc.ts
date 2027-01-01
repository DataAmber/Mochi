import { z } from 'zod';

export const APP_PING_CHANNEL = 'app:ping';

export const AppPingResultSchema = z
  .object({
    ok: z.literal(true),
    message: z.literal('pong'),
  })
  .strict();

export type AppPingResult = z.infer<typeof AppPingResultSchema>;
