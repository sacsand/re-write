import { postJson, ProviderError, type ProviderAdapter } from './http';

interface MessagesResponse {
  content?: { type?: string; text?: string }[];
}

export const anthropicAdapter: ProviderAdapter = async ({
  apiKey,
  model,
  system,
  user,
  signal,
}) => {
  const body = await postJson('anthropic', 'https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      // Without this header Anthropic refuses requests that originate from a browser.
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    signal,
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      temperature: 0.8,
      system,
      messages: [
        { role: 'user', content: user },
        // Prefilling the opening brace keeps Claude from wrapping the JSON in prose.
        { role: 'assistant', content: '{' },
      ],
    }),
  });

  const text = (body as MessagesResponse).content
    ?.filter((block) => block.type === 'text')
    .map((block) => block.text ?? '')
    .join('');
  if (!text) {
    throw new ProviderError('Claude returned an empty response.');
  }
  return `{${text}`;
};
