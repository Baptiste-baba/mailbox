import Anthropic from '@anthropic-ai/sdk';

// Bounds each try's wait for an answer to begin: the opening of a stream, or the whole of an answer
// given at once. The call as a whole, retries and stream included, has CLAUDE_CALL_DEADLINE_MS.
const CLAUDE_TIMEOUT_MS = 60_000;
// The SDK retries only what can pass on its own (network, 408, 409, 429 and 5xx), after a growing
// delay or the one the API asks for: two retries ride out a short overload.
const CLAUDE_MAX_RETRIES = 2;

export function createClaude(apiKey: string): Anthropic {
  return new Anthropic({
    apiKey,
    timeout: CLAUDE_TIMEOUT_MS,
    maxRetries: CLAUDE_MAX_RETRIES,
    // The SDK logs to the console, outside the app's logs, and can print what it received: a mail
    // must not reach a log that way. Its failures reach the app as errors all the same.
    logLevel: 'off',
  });
}
