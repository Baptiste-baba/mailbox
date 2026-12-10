import { AnthropicError, APIError, APIUserAbortError } from '@anthropic-ai/sdk';
import { AppError } from '@mailbox/shared';

// The two spend caps of the API: the monthly one of the usage tier, and the one of a contract.
const SPEND_CAPS_REACHED: ReadonlySet<string> = new Set([
  'enforced_spend_limit_reached',
  'contract_spend_limit_reached',
]);

// A failure during a stream carries no status, hence the checks on the type of the error as well.
function isCreditExhausted(error: APIError): boolean {
  if (error.status === 402 || error.type === 'billing_error') return true;
  return error.errorCode !== null && SPEND_CAPS_REACHED.has(error.errorCode);
}

// A revoked or wrong key, or one not allowed to use the model: no retry will change it.
function isKeyRejected(error: APIError): boolean {
  if (error.status === 401 || error.status === 403) return true;
  return error.type === 'authentication_error' || error.type === 'permission_error';
}

/**
 * The error of the app for a call to Claude that failed, or undefined when the failure is not
 * Claude's: the caller's signal cut the call, which is no failure, or the error does not come from
 * the SDK, which is a bug to let through as it is.
 */
export function toAiError(error: unknown): AppError | undefined {
  if (error instanceof APIUserAbortError || !(error instanceof AnthropicError)) return undefined;
  if (error instanceof APIError && isCreditExhausted(error)) {
    return new AppError('AI_CREDIT_EXHAUSTED', 'The AI credit is exhausted', { cause: error });
  }
  if (error instanceof APIError && isKeyRejected(error)) {
    return new AppError('AI_KEY_REJECTED', 'The Claude API key was rejected', { cause: error });
  }
  // Overload, rate limit, network, time-out, a stream cut short, and the request errors (400, 404)
  // that only a change of the app can fix: the reader is told the summary is unavailable.
  return new AppError('AI_UNAVAILABLE', 'Claude is unavailable', { cause: error });
}
