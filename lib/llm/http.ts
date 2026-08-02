import { PROVIDER_LABELS } from '../settings';
import type { ProviderId } from '../types';

export interface ProviderCall {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  /** When false, request plain text instead of JSON. Defaults to true. */
  json?: boolean;
  signal?: AbortSignal;
}

/** Returns the raw assistant text, which callers parse as JSON unless json is false. */
export type ProviderAdapter = (call: ProviderCall) => Promise<string>;

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

/** Digs the human-readable reason out of the various provider error envelopes. */
function extractDetail(body: string): string {
  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: string } | string;
      message?: string;
    };
    const err = parsed.error;
    if (typeof err === 'string') return err;
    if (err?.message) return err.message;
    if (parsed.message) return parsed.message;
  } catch {
    // Not JSON; fall through to the raw body.
  }
  return body.slice(0, 300).trim();
}

export function describeHttpError(
  provider: ProviderId,
  status: number,
  body: string,
): ProviderError {
  const name = PROVIDER_LABELS[provider];
  const detail = extractDetail(body);

  const prefix = (() => {
    switch (status) {
      case 400:
        return `${name} rejected the request. Check that the model name is valid.`;
      case 401:
      case 403:
        return `${name} rejected your API key. Open the extension options and paste a valid key.`;
      case 404:
        return `${name} has no model by that name. Pick a different model in options.`;
      case 413:
        return 'The draft plus reference material is too long for this model.';
      case 429:
        return `${name} is rate limiting you, or the account is out of credit. Wait a moment and retry.`;
      case 500:
      case 502:
      case 503:
      case 529:
        return `${name} is having trouble right now. Try again in a moment.`;
      default:
        return `${name} returned an error (HTTP ${status}).`;
    }
  })();

  return new ProviderError(detail ? `${prefix}\n\n${detail}` : prefix, status);
}

export async function postJson(
  provider: ProviderId,
  url: string,
  init: RequestInit,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ProviderError(
      `Could not reach ${PROVIDER_LABELS[provider]}. Check your internet connection.`,
    );
  }

  if (!response.ok) {
    throw describeHttpError(provider, response.status, await response.text());
  }
  return response.json();
}
