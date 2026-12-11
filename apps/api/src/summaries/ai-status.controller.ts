import type { ClaudeDeps } from '@mailbox/ai';
import { AI_STATUS_PATH, type AiStatus } from '@mailbox/shared';
import { Controller, Get, Inject } from '@nestjs/common';
import { CLAUDE_DEPS } from './claude-deps.ts';

@Controller()
export class AiStatusController {
  constructor(@Inject(CLAUDE_DEPS) private readonly claude: ClaudeDeps | undefined) {}

  @Get(AI_STATUS_PATH)
  status(): AiStatus {
    return { configured: this.claude !== undefined };
  }
}
