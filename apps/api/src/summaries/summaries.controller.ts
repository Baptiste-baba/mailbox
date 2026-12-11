import {
  type SummariesQuery,
  summariesQuerySchema,
  summaryEventSchema,
  threadSummariesPath,
} from '@mailbox/shared';
import { Controller, type MessageEvent, Param, Query, Sse, SseSignal } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { SummariesService } from './summaries.service.ts';

@Controller()
export class SummariesController {
  constructor(private readonly summaries: SummariesService) {}

  /**
   * Async on purpose: every refusal is thrown before the stream opens, so it answers as the
   * usual JSON error and not inside an event stream the app would have to interpret.
   * @param signal Cut when this reader leaves: nothing more is told to it, and nothing is made for
   * it if the generation of its summaries has not started; started, it goes to its end, every call
   * of it, and is kept.
   * @throws AppError AI_NOT_CONFIGURED, THREAD_NOT_FOUND
   */
  @Sse(threadSummariesPath(':threadId'))
  async summariesOfThread(
    @Param('threadId') threadId: string,
    @Query({ schema: summariesQuerySchema }) query: SummariesQuery,
    @SseSignal() signal: AbortSignal,
  ): Promise<Observable<MessageEvent>> {
    const events = await this.summaries.events(threadId, query, signal);
    return events.pipe(map((event) => ({ data: summaryEventSchema.parse(event) })));
  }
}
