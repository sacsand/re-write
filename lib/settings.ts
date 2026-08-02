import { browser } from 'wxt/browser';
import type { ProviderId, Settings, Tone } from './types';

const SETTINGS_KEY = 'settings';

export const DEFAULT_TONES: Tone[] = [
  {
    id: 'professional',
    label: 'Professional',
    instruction:
      'Clear, polished and businesslike. Confident without being stiff or corporate.',
  },
  {
    id: 'friendly',
    label: 'Friendly',
    instruction:
      'Warm and conversational, like writing to a colleague you get along with. Contractions are fine.',
  },
  {
    id: 'concise',
    label: 'Concise',
    instruction:
      'As short as possible while keeping every fact. Cut filler, hedging and pleasantries.',
  },
  {
    id: 'persuasive',
    label: 'Persuasive',
    instruction:
      'Lead with the value to the reader and end with one clear, low-friction ask.',
  },
  {
    id: 'grammar',
    label: 'Fix grammar only',
    instruction:
      'Correct spelling, grammar and punctuation only. Preserve the original wording, voice and structure as closely as possible.',
  },
];

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  anthropic: 'Anthropic Claude',
  deepseek: 'DeepSeek',
};

export const PROVIDER_KEY_URLS: Record<ProviderId, string> = {
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/app/apikey',
  anthropic: 'https://console.anthropic.com/settings/keys',
  deepseek: 'https://platform.deepseek.com/api_keys',
};

/** Suggested models per provider. The field stays free-text so new models work without an update. */
export const PROVIDER_MODELS: Record<ProviderId, string[]> = {
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
  gemini: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-pro'],
  anthropic: [
    'claude-3-5-haiku-latest',
    'claude-sonnet-4-5',
    'claude-3-7-sonnet-latest',
  ],
  // The deepseek-chat and deepseek-reasoner aliases were retired in July 2026.
  deepseek: ['deepseek-v4-flash', 'deepseek-v4-pro'],
};

export const DEFAULT_SETTINGS: Settings = {
  provider: 'openai',
  providers: {
    openai: { apiKey: '', model: 'gpt-4o-mini' },
    gemini: { apiKey: '', model: 'gemini-2.5-flash' },
    anthropic: { apiKey: '', model: 'claude-3-5-haiku-latest' },
    deepseek: { apiKey: '', model: 'deepseek-v4-flash' },
  },
  tones: DEFAULT_TONES,
  defaultToneId: 'professional',
  variantCount: 3,
  enabled: true,
  disabledSites: [],
  showBubble: true,
  theme: 'system',
  saveHistory: true,
  historyLimit: 200,
  saveSessions: true,
  sessionsLimit: 100,
  speechLang: 'en-US',
};

/** Merges stored values over defaults so new settings keys work on old installs. */
function normalize(stored: unknown): Settings {
  const raw = (stored ?? {}) as Partial<Settings>;
  const providers = { ...DEFAULT_SETTINGS.providers };
  for (const id of Object.keys(providers) as ProviderId[]) {
    providers[id] = { ...providers[id], ...raw.providers?.[id] };
  }
  const tones = raw.tones?.length ? raw.tones : DEFAULT_TONES;
  const defaultToneId = tones.some((t) => t.id === raw.defaultToneId)
    ? raw.defaultToneId!
    : tones[0]!.id;

  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    providers,
    tones,
    defaultToneId,
    variantCount: Math.min(5, Math.max(1, raw.variantCount ?? 3)),
    historyLimit: Math.min(2000, Math.max(10, raw.historyLimit ?? 200)),
    saveSessions: raw.saveSessions ?? true,
    sessionsLimit: Math.min(1000, Math.max(10, raw.sessionsLimit ?? 100)),
    disabledSites: raw.disabledSites ?? [],
  };
}

export async function getSettings(): Promise<Settings> {
  const result = await browser.storage.local.get(SETTINGS_KEY);
  return normalize(result[SETTINGS_KEY]);
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const next = normalize({ ...current, ...patch });
  await browser.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export function onSettingsChanged(cb: (settings: Settings) => void): () => void {
  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string,
  ) => {
    if (areaName !== 'local' || !changes[SETTINGS_KEY]) return;
    cb(normalize(changes[SETTINGS_KEY].newValue));
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

export function activeProviderConfig(settings: Settings) {
  return settings.providers[settings.provider];
}

export function hasApiKey(settings: Settings): boolean {
  return activeProviderConfig(settings).apiKey.trim().length > 0;
}

export function isSiteEnabled(settings: Settings, hostname: string): boolean {
  if (!settings.enabled) return false;
  const host = hostname.toLowerCase().replace(/^www\./, '');
  return !settings.disabledSites.some((site) => {
    const s = site.toLowerCase().replace(/^www\./, '');
    return host === s || host.endsWith(`.${s}`);
  });
}
