import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  databaseUrlSchema,
  googleClientOf,
  googleClientVariables,
  HALF_GOOGLE_CLIENT_ISSUE,
  isWholeGoogleClient,
  logLevelSchema,
  optionalTextSchema,
  portSchema,
  secretKeySchema,
} from '@mailbox/config';
import * as z from 'zod';
import { appUrlSchema } from './app-url.ts';
import { trustedProxiesSchema } from './trusted-proxies.ts';

const webDirectorySchema = z
  .string()
  .min(1)
  .transform((directory) => resolve(directory))
  .refine((directory) => existsSync(join(directory, 'index.html')), {
    message: 'Must be the folder of the built web app, containing index.html',
  });

const apiEnvironmentSchema = z
  .object({
    DATABASE_URL: databaseUrlSchema,
    MAILBOX_SECRET_KEY: secretKeySchema,
    MAILBOX_URL: appUrlSchema,
    API_HOST: z.string().min(1).default('127.0.0.1'),
    API_PORT: portSchema.default(3000),
    // Unset in development, where Vite serves the web app itself.
    WEB_DIRECTORY: webDirectorySchema.optional(),
    LOG_LEVEL: logLevelSchema.default('info'),
    // Unset, no X-Forwarded-For header is trusted: every request counts as the proxy's own.
    TRUSTED_PROXIES: trustedProxiesSchema.optional(),
    // Unset, no Gmail mailbox can be connected: the rest of the app works without them.
    ...googleClientVariables,
    // Unset, no summary is written: the rest of the app works without the AI.
    ANTHROPIC_API_KEY: optionalTextSchema,
  })
  .refine(isWholeGoogleClient, HALF_GOOGLE_CLIENT_ISSUE)
  .transform((environment) => ({
    databaseUrl: environment.DATABASE_URL,
    secretKey: environment.MAILBOX_SECRET_KEY,
    appUrl: environment.MAILBOX_URL,
    host: environment.API_HOST,
    port: environment.API_PORT,
    webDirectory: environment.WEB_DIRECTORY,
    logLevel: environment.LOG_LEVEL,
    trustedProxies: environment.TRUSTED_PROXIES ?? [],
    google: googleClientOf(environment),
    anthropicApiKey: environment.ANTHROPIC_API_KEY,
  }));

export type ApiConfig = z.output<typeof apiEnvironmentSchema>;

export function parseApiConfig(environment: Record<string, string | undefined>) {
  return apiEnvironmentSchema.safeParse(environment);
}
