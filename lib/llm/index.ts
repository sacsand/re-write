import { activeProviderConfig, PROVIDER_LABELS } from '../settings';
import type { GenerateRequest, HistoryEntry, Settings, Variant } from '../types';
import { anthropicAdapter } from './anthropic';
import { deepseekAdapter } from './deepseek';
import { geminiAdapter } from './gemini';
import { openaiAdapter } from './openai';
import { ProviderError, type ProviderAdapter } from './http';
import { buildUserPrompt, SYSTEM_PROMPT } from './prompts';

const ADAPTERS: Record<Settings['provider'], ProviderAdapter> = {
  openai: openaiAdapter,
  gemini: geminiAdapter,
  anthropic: anthropicAdapter,
  deepseek: deepseekAdapter,
};

/** Models like to wrap JSON in prose or code fences; pull out the outermost object. */
function extractJson(raw: string): string {
  const withoutFences = raw
    .replace(/^\s*```(?:json)?/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const start = withoutFences.indexOf('{');
  const end = withoutFences.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return withoutFences;
  return withoutFences.slice(start, end + 1);
}

function cleanText(value: string): string {
  let text = value.trim();
  // Strip a stray pair of wrapping quotes without touching quoted content inside.
  if (text.length > 1 && text.startsWith('"') && text.endsWith('"')) {
    const inner = text.slice(1, -1);
    if (!inner.includes('"')) text = inner;
  }
  return text.trim();
}

function parseVariants(raw: string, limit: number): Variant[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJson(raw));
  } catch {
    // Some models ignore the JSON instruction entirely. Treat the reply as one variant
    // rather than failing the whole request.
    const fallback = cleanText(raw);
    if (!fallback) throw new ProviderError('The model returned an empty rewrite.');
    return [{ label: 'Rewrite', text: fallback }];
  }

  const list = Array.isArray(parsed)
    ? parsed
    : ((parsed as { variants?: unknown }).variants ?? []);
  if (!Array.isArray(list)) {
    throw new ProviderError('The model returned an unexpected response shape.');
  }

  const seen = new Set<string>();
  const variants: Variant[] = [];
  for (const [index, item] of list.entries()) {
    const record = (typeof item === 'string' ? { text: item } : item) as {
      label?: unknown;
      text?: unknown;
    };
    const text = cleanText(String(record.text ?? ''));
    if (!text) continue;

    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const label = String(record.label ?? '').trim() || `Version ${index + 1}`;
    variants.push({ label, text });
    if (variants.length >= limit) break;
  }

  if (!variants.length) {
    throw new ProviderError('The model returned no usable rewrites. Try again.');
  }
  return variants;
}

export async function generateVariants(
  settings: Settings,
  request: GenerateRequest,
  contextEntries: HistoryEntry[],
  signal?: AbortSignal,
): Promise<Variant[]> {
  const config = activeProviderConfig(settings);
  if (!config.apiKey.trim()) {
    throw new ProviderError(
      `No ${PROVIDER_LABELS[settings.provider]} API key saved yet. Add one in the extension options.`,
    );
  }
  if (!request.text.trim()) {
    throw new ProviderError('Write or dictate something first.');
  }

  const tone = settings.tones.find((t) => t.id === request.toneId);
  const user = buildUserPrompt({
    request,
    tone,
    variantCount: settings.variantCount,
    contextEntries,
  });

  const raw = await ADAPTERS[settings.provider]({
    apiKey: config.apiKey.trim(),
    model: config.model.trim(),
    system: SYSTEM_PROMPT,
    user,
    signal,
  });

  return parseVariants(raw, settings.variantCount);
}

/** Minimal round trip used by the "Test connection" button in options. */
export async function testProvider(
  settings: Settings,
): Promise<{ model: string; sample: string }> {
  const config = activeProviderConfig(settings);
  if (!config.apiKey.trim()) {
    throw new ProviderError('Paste an API key first.');
  }

  const raw = await ADAPTERS[settings.provider]({
    apiKey: config.apiKey.trim(),
    model: config.model.trim(),
    system:
      'Reply with JSON only, in the shape {"variants":[{"label":"Test","text":"..."}]}.',
    user: 'Rewrite this in a friendly tone: "hey just checking this works". Produce exactly 1 variant.',
  });

  const [first] = parseVariants(raw, 1);
  return { model: config.model.trim(), sample: first!.text };
}

export { ProviderError } from './http';
