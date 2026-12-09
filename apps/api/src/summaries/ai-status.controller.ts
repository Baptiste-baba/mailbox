import { AI_STATUS_PATH, type AiStatus } from '@mailbox/shared';
import { Controller, Get, Inject } from '@nestjs/common';
import { ANTHROPIC_API_KEY } from './anthropic-api-key.ts';

@Controller()
export class AiStatusController {
  constructor(@Inject(ANTHROPIC_API_KEY) private readonly apiKey: string | undefined) {}

  @Get(AI_STATUS_PATH)
  status(): AiStatus {
    return { configured: this.apiKey !== undefined };
  }
}
