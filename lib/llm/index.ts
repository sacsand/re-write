import { activeProviderConfig, PROVIDER_LABELS } from '../settings';
import type {
  ChatMessage,
  ChatSession,
  ContextProfile,
  GenerateRequest,
  HistoryEntry,
  Settings,
  Variant,
} from '../types';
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
  contextSessions: ChatSession[] = [],
  contextProfiles: ContextProfile[] = [],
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
    contextSessions,
    contextProfiles,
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

const CHAT_SYSTEM_PROMPT = `You are a helpful assistant inside a browser extension. The user is chatting with you to think through something, get advice, or gather facts they may later turn into a message or post.

- Be concise and practical.
- Ask clarifying questions if the request is ambiguous.
- Do not assume you can browse the live web; use only the conversation context and your training data.
- Reply in the same language the user wrote in.`;

const SUMMARY_SYSTEM_PROMPT = `You are an indexing assistant. Summarize the following chat conversation in one or two sentences. Capture only the key facts, decisions, and topics so someone can later pick this session as context for writing a message. Be concise.`;

function formatTranscript(messages: ChatMessage[], newMessage?: string): string {
  const lines = messages.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`);
  if (newMessage) lines.push(`User: ${newMessage}`);
  return lines.join('\n\n');
}

export async function chatReply(
  settings: Settings,
  session: ChatSession | null,
  message: string,
  signal?: AbortSignal,
): Promise<{ reply: string }> {
  const config = activeProviderConfig(settings);
  if (!config.apiKey.trim()) {
    throw new ProviderError(
      `No ${PROVIDER_LABELS[settings.provider]} API key saved yet. Add one in the extension options.`,
    );
  }
  if (!message.trim()) {
    throw new ProviderError('Type a message first.');
  }

  const context = session ? formatTranscript(session.messages) : 'No previous conversation.';
  const user = `${context}\n\n---\n\nReply to the user\'s next message. Keep it concise and helpful.\n\nUser: ${message.trim()}`;

  const raw = await ADAPTERS[settings.provider]({
    apiKey: config.apiKey.trim(),
    model: config.model.trim(),
    system: CHAT_SYSTEM_PROMPT,
    user,
    json: false,
    signal,
  });

  return { reply: raw.trim() };
}

export async function summarizeChat(
  settings: Settings,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const config = activeProviderConfig(settings);
  if (!config.apiKey.trim() || messages.length === 0) return '';

  try {
    const raw = await ADAPTERS[settings.provider]({
      apiKey: config.apiKey.trim(),
      model: config.model.trim(),
      system: SUMMARY_SYSTEM_PROMPT,
      user: formatTranscript(messages),
      json: false,
      signal,
    });
    return raw.trim();
  } catch {
    // Summaries are nice-to-have; do not fail the whole chat if summarization errors.
    return '';
  }
}

export { ProviderError } from './http';
