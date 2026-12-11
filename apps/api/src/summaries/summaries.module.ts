import { type DynamicModule, Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { ApiConfig } from '../config/api-config.ts';
import { AiStatusController } from './ai-status.controller.ts';
import { CLAUDE_DEPS, createClaudeDeps } from './claude-deps.ts';
import { SummariesController } from './summaries.controller.ts';
import { SummariesService } from './summaries.service.ts';

@Module({})
class SummariesModule {}

/** @param config What the summaries need of the configuration. */
export function createSummariesModule(config: Pick<ApiConfig, 'anthropicApiKey'>): DynamicModule {
  return {
    module: SummariesModule,
    controllers: [AiStatusController, SummariesController],
    providers: [
      {
        provide: CLAUDE_DEPS,
        inject: [PinoLogger],
        // The logger of the api, out of any request: the calls of every opening share the client.
        useFactory: (logger: PinoLogger) =>
          createClaudeDeps(config.anthropicApiKey, logger.logger.child({ context: 'Claude' })),
      },
      SummariesService,
    ],
  };
}
