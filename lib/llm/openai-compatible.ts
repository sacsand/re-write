import { PROVIDER_LABELS } from '../settings';
import type { ProviderId } from '../types';
import { postJson, ProviderError, type ProviderAdapter } from './http';

interface ChatCompletion {
  choices?: { message?: { content?: string }; finish_reason?: string }[];
}

export interface OpenAiCompatibleOptions {
  provider: ProviderId;
  url: string;
  /** Provider-specific body fields merged into the request. */
  extraBody?: Record<string, unknown>;
  maxTokens?: number;
}

/**
 * Shared adapter for providers that speak the OpenAI chat completions dialect.
 * OpenAI and DeepSeek differ only in the endpoint and a few body fields.
 */
export function createOpenAiCompatibleAdapter({
  provider,
  url,
  extraBody,
  maxTokens,
}: OpenAiCompatibleOptions): ProviderAdapter {
  return async ({ apiKey, model, system, user, json = true, signal }) => {
    const body = await postJson(provider, url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal,
      body: JSON.stringify({
        model,
        temperature: 0.8,
        ...(json ? { response_format: { type: 'json_object' } } : {}),
        ...(maxTokens ? { max_tokens: maxTokens } : {}),
        ...extraBody,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });

    const choice = (body as ChatCompletion).choices?.[0];
    const content = choice?.message?.content;
    if (!content) {
      throw new ProviderError(`${PROVIDER_LABELS[provider]} returned an empty response.`);
    }
    if (choice.finish_reason === 'length') {
      throw new ProviderError(
        `${PROVIDER_LABELS[provider]} cut the reply off before it finished. Try a shorter draft or fewer versions.`,
      );
    }
    return content;
  };
}
