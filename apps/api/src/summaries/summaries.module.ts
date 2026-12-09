import { type DynamicModule, Module } from '@nestjs/common';
import type { ApiConfig } from '../config/api-config.ts';
import { ThreadsModule } from '../threads/threads.module.ts';
import { AiStatusController } from './ai-status.controller.ts';
import { ANTHROPIC_API_KEY } from './anthropic-api-key.ts';
import { SummariesController } from './summaries.controller.ts';

@Module({})
class SummariesModule {}

/** @param config What the summaries need of the configuration. */
export function createSummariesModule(config: Pick<ApiConfig, 'anthropicApiKey'>): DynamicModule {
  return {
    module: SummariesModule,
    imports: [ThreadsModule],
    controllers: [AiStatusController, SummariesController],
    providers: [{ provide: ANTHROPIC_API_KEY, useValue: config.anthropicApiKey }],
  };
}
