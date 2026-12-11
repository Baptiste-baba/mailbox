import * as z from 'zod';
import { evalThreadSchema } from './eval-thread.ts';

/**
 * Where the real mails of the evaluation and its reports are written: ignored by Git, kept on the
 * machine that ran it, and deleted once the models are chosen.
 */
export const LOCAL_DIRECTORY = new URL('./local/', import.meta.url);

/** The sample of real threads that `pnpm --filter @mailbox/ai eval:sample` draws. */
export const LOCAL_SAMPLE_FILE = new URL('real-mails.json', LOCAL_DIRECTORY);

export const localSampleSchema = z.object({ threads: z.array(evalThreadSchema) });

export type LocalSample = z.infer<typeof localSampleSchema>;
