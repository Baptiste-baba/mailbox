import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { createAuthModule } from './auth/auth.module.ts';
import type { ApiConfig } from './config/api-config.ts';
import { DatabaseModule } from './database/database.module.ts';
import { createValidationPipe } from './errors/create-validation-pipe.ts';
import { GlobalExceptionFilter } from './errors/global-exception.filter.ts';
import { createEventsModule } from './events/events.module.ts';
import { HealthModule } from './health/health.module.ts';
import { createHttpLoggerOptions } from './logging/logger-options.ts';
import { createMailboxesModule } from './mailboxes/mailboxes.module.ts';
import { MessagesModule } from './messages/messages.module.ts';
import { createSummariesModule } from './summaries/summaries.module.ts';
import { ThreadsModule } from './threads/threads.module.ts';

@Module({})
class AppModule {}

export function createAppModule(config: ApiConfig): DynamicModule {
  return {
    module: AppModule,
    imports: [
      LoggerModule.forRoot({ pinoHttp: createHttpLoggerOptions(config.logLevel) }),
      DatabaseModule.register(config.databaseUrl),
      HealthModule,
      createAuthModule(config.secretKey, config.appUrl),
      createMailboxesModule(config),
      ThreadsModule,
      createSummariesModule(config),
      MessagesModule,
      createEventsModule(config.databaseUrl),
    ],
    providers: [
      { provide: APP_FILTER, useClass: GlobalExceptionFilter },
      { provide: APP_PIPE, useValue: createValidationPipe() },
    ],
  };
}
