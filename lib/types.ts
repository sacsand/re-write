export type ProviderId = 'openai' | 'gemini' | 'anthropic' | 'deepseek';

export interface ProviderConfig {
  apiKey: string;
  model: string;
}

export interface Tone {
  id: string;
  label: string;
  instruction: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

export interface ChatSession {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  summary: string;
  messages: ChatMessage[];
  pinned?: boolean;
}

export interface ContextProfile {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  content: string;
  pinned?: boolean;
}

export interface Settings {
  provider: ProviderId;
  providers: Record<ProviderId, ProviderConfig>;
  tones: Tone[];
  defaultToneId: string;
  variantCount: number;
  /** Global kill switch for the in-page UI. */
  enabled: boolean;
  /** Hostnames the bubble and shortcut are suppressed on. */
  disabledSites: string[];
  showBubble: boolean;
  theme: ThemePreference;
  saveHistory: boolean;
  historyLimit: number;
  speechLang: string;
  saveSessions: boolean;
  sessionsLimit: number;
}

export interface Variant {
  label: string;
  text: string;
}

export interface GenerateRequest {
  text: string;
  toneId: string;
  customInstruction?: string;
  /** Past entries the user picked as reference material for this rewrite. */
  contextEntryIds?: string[];
  /** Past chat sessions the user picked as reference material for this rewrite. */
  contextSessionIds?: string[];
  /** Saved context profiles the user picked as reference material for this rewrite. */
  contextProfileIds?: string[];
  fieldDescription?: string;
  pageTitle?: string;
  url?: string;
}

export interface GenerateResult {
  variants: Variant[];
  provider: ProviderId;
  model: string;
  /** Set when the request succeeded and history recording is enabled. */
  historyId?: string;
}

export interface ChatRequest {
  sessionId?: string;
  message: string;
}

export interface ChatResult {
  sessionId: string;
  reply: string;
  summary: string;
}

export interface HistoryEntry {
  id: string;
  createdAt: number;
  updatedAt: number;
  /** Raw text the user typed or dictated. */
  original: string;
  /** Text actually inserted into the page, once the user applies a variant. */
  applied?: string;
  variants: Variant[];
  toneId?: string;
  customInstruction?: string;
  url?: string;
  hostname?: string;
  title?: string;
  provider?: ProviderId;
  model?: string;
  pinned?: boolean;
}
