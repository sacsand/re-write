import { postJson, ProviderError, type ProviderAdapter } from './http';

interface MessagesResponse {
  content?: { type?: string; text?: string }[];
}

export const anthropicAdapter: ProviderAdapter = async ({
  apiKey,
  model,
  system,
  user,
  json = true,
  signal,
}) => {
  const messages: { role: 'user' | 'assistant'; content: string }[] = [
    { role: 'user', content: user },
  ];
  if (json) {
    // Prefilling the opening brace keeps Claude from wrapping the JSON in prose.
    messages.push({ role: 'assistant', content: '{' });
  }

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
      messages,
    }),
  });

  const text = (body as MessagesResponse).content
    ?.filter((block) => block.type === 'text')
    .map((block) => block.text ?? '')
    .join('');
  if (!text) {
    throw new ProviderError('Claude returned an empty response.');
  }
  return json ? `{${text}` : text;
};
