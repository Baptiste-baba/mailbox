import { errorResponseSchema } from '@mailbox/shared';
import type * as z from 'zod';
import { ApiError } from './api-error.ts';
import { ServerUnreachableError } from './server-unreachable-error.ts';

const READ_TIMEOUT_MS = 15_000;
// The api carries an action out even once the browser stops waiting: given up too soon, an action
// that succeeds would be told as failed. The longest the api takes is to finish connecting a
// mailbox: two requests to the provider, of three attempts of 10 s at most each
// (packages/providers/src/http/send-request.ts).
const ACTION_TIMEOUT_MS = 90_000;

interface ApiRequest {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal | undefined;
}

/** The address of a path of the api, as the app reaches it. */
export function apiUrl(path: string): string {
  return `/api${path}`;
}

/**
 * The error the api answered with. A proxy in front of the api may answer with a page of its own,
 * not with the error format: that one reads as an error of the server.
 */
async function apiErrorOf(response: Response): Promise<ApiError> {
  const error = errorResponseSchema.safeParse(await response.json().catch(() => undefined));
  return error.success
    ? new ApiError(error.data.code, response.status, error.data.details)
    : new ApiError('INTERNAL_ERROR', response.status);
}

/**
 * Sends a request to `path` of the api, and gives the answer unless it is an error.
 * @param signal What the caller gives the request up with, apart from any timeout in `init`.
 * @throws ApiError when the api answers with an error, ServerUnreachableError when it does not
 * answer.
 */
export async function apiResponse(
  path: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
): Promise<Response> {
  const response = await fetch(apiUrl(path), init).catch((cause: unknown) => {
    // Cancelled by the caller: not a failure of the server.
    if (signal?.aborted === true) {
      throw cause;
    }
    throw new ServerUnreachableError(cause);
  });
  if (!response.ok) {
    throw await apiErrorOf(response);
  }
  return response;
}

function requestApi(path: string, { method, body, signal }: ApiRequest): Promise<Response> {
  const timeout = AbortSignal.timeout(method === 'GET' ? READ_TIMEOUT_MS : ACTION_TIMEOUT_MS);
  const headers = new Headers({ accept: 'application/json' });
  if (body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  const init: RequestInit = {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
  };
  return apiResponse(path, init, signal);
}

/**
 * Gets `path` from the api and checks the answer against the contract.
 * @throws ApiError when the api answers with an error, ServerUnreachableError when it does not
 * answer.
 */
export async function fetchApi<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  signal?: AbortSignal,
): Promise<z.output<Schema>> {
  const response = await requestApi(path, { method: 'GET', signal });
  return schema.parse(await response.json());
}

/**
 * Sends `body` to `path` as JSON, and checks the answer against the contract.
 * @throws ApiError when the api answers with an error, ServerUnreachableError when it does not
 * answer.
 */
export async function postApi<Schema extends z.ZodType>(
  path: string,
  body: unknown,
  schema: Schema,
): Promise<z.output<Schema>> {
  const response = await requestApi(path, { method: 'POST', body });
  return schema.parse(await response.json());
}

/**
 * Sends `body` to `path` as JSON, or nothing when it is undefined, for an action the api answers
 * with no content.
 * @throws ApiError when the api answers with an error, ServerUnreachableError when it does not
 * answer.
 */
export async function sendApi(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body: unknown,
): Promise<void> {
  await requestApi(path, { method, body });
}
