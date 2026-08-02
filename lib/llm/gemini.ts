import { postJson, ProviderError, type ProviderAdapter } from './http';

interface GenerateContentResponse {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
}

export const geminiAdapter: ProviderAdapter = async ({
  apiKey,
  model,
  system,
  user,
  json = true,
  signal,
}) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent`;

  const body = await postJson('gemini', url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        temperature: 0.8,
        responseMimeType: json ? 'application/json' : 'text/plain',
      },
    }),
  });

  const payload = body as GenerateContentResponse;
  if (payload.promptFeedback?.blockReason) {
    throw new ProviderError(
      `Gemini blocked this request (${payload.promptFeedback.blockReason}).`,
    );
  }

  const text = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('');
  if (!text) {
    throw new ProviderError('Gemini returned an empty response.');
  }
  return text;
};
