import {
  AppError,
  type SummariesQuery,
  summariesQuerySchema,
  summaryEventSchema,
  threadSummariesPath,
} from '@mailbox/shared';
import { Controller, Inject, type MessageEvent, Param, Query, Sse } from '@nestjs/common';
import { from, map, type Observable } from 'rxjs';
import { ThreadsService } from '../threads/threads.service.ts';
import { ANTHROPIC_API_KEY } from './anthropic-api-key.ts';
import { fakeSummaryEvents } from './fake-summary-events.ts';

@Controller()
export class SummariesController {
  constructor(
    private readonly threads: ThreadsService,
    @Inject(ANTHROPIC_API_KEY) private readonly apiKey: string | undefined,
  ) {}

  /**
   * Async on purpose: every refusal is thrown before the stream opens, so it answers as the
   * usual JSON error and not inside an event stream the app would have to interpret.
   * @throws AppError THREAD_NOT_FOUND, AI_NOT_CONFIGURED
   */
  @Sse(threadSummariesPath(':threadId'))
  async summaries(
    @Param('threadId') threadId: string,
    @Query({ schema: summariesQuerySchema }) _query: SummariesQuery,
  ): Promise<Observable<MessageEvent>> {
    const thread = await this.threads.get(threadId);
    if (this.apiKey === undefined) {
      throw new AppError('AI_NOT_CONFIGURED', 'The AI is not configured on this instance');
    }
    return from(fakeSummaryEvents(thread)).pipe(
      map((event) => ({ data: summaryEventSchema.parse(event) })),
    );
  }
}
