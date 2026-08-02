import { browser } from 'wxt/browser';
import { getSettings } from './settings';
import type { ChatMessage, ChatSession, ProviderId } from './types';

const SESSIONS_KEY = 'sessions';

async function readAll(): Promise<ChatSession[]> {
  const result = await browser.storage.local.get(SESSIONS_KEY);
  const sessions = result[SESSIONS_KEY];
  return Array.isArray(sessions) ? (sessions as ChatSession[]) : [];
}

async function writeAll(sessions: ChatSession[]): Promise<void> {
  await browser.storage.local.set({ [SESSIONS_KEY]: sessions });
}

/** Drops the oldest unpinned sessions once the store exceeds the configured limit. */
function enforceLimit(sessions: ChatSession[], limit: number): ChatSession[] {
  if (sessions.length <= limit) return sessions;
  const pinned = sessions.filter((s) => s.pinned);
  const rest = sessions.filter((s) => !s.pinned);
  const keep = Math.max(0, limit - pinned.length);
  const kept = new Set(rest.slice(0, keep).map((s) => s.id));
  return sessions.filter((s) => s.pinned || kept.has(s.id));
}

function matches(session: ChatSession, needle: string): boolean {
  const haystack = [session.title, session.summary, ...session.messages.map((m) => m.text)]
    .join('\n')
    .toLowerCase();
  return needle
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export async function listSessions(
  query?: string,
  limit = 100,
): Promise<ChatSession[]> {
  const sessions = await readAll();
  const filtered = query?.trim() ? sessions.filter((s) => matches(s, query)) : sessions;
  return filtered
    .slice()
    .sort(
      (a, b) =>
        Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.updatedAt - a.updatedAt,
    )
    .slice(0, limit);
}

export async function getSessions(ids: string[]): Promise<ChatSession[]> {
  if (!ids.length) return [];
  const sessions = await readAll();
  const byId = new Map(sessions.map((s) => [s.id, s]));
  return ids
    .map((id) => byId.get(id))
    .filter((session): session is ChatSession => Boolean(session));
}

export async function addSession(
  session: Omit<ChatSession, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<ChatSession> {
  const settings = await getSettings();
  const now = Date.now();
  const record: ChatSession = {
    ...session,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  };
  const sessions = enforceLimit([record, ...(await readAll())], settings.sessionsLimit);
  await writeAll(sessions);
  return record;
}

async function update(id: string, patch: Partial<ChatSession>): Promise<void> {
  const sessions = await readAll();
  const index = sessions.findIndex((s) => s.id === id);
  if (index === -1) return;
  sessions[index] = { ...sessions[index]!, ...patch, updatedAt: Date.now() };
  await writeAll(sessions);
}

export function updateSession(id: string, patch: Partial<ChatSession>): Promise<void> {
  return update(id, patch);
}

export async function appendMessage(
  id: string,
  message: ChatMessage,
  summary?: string,
): Promise<void> {
  const sessions = await readAll();
  const session = sessions.find((s) => s.id === id);
  if (!session) return;
  await update(id, {
    messages: [...session.messages, message],
    ...(summary ? { summary } : {}),
  });
}

export function markPinned(id: string, pinned: boolean): Promise<void> {
  return update(id, { pinned });
}

export async function removeSession(id: string): Promise<void> {
  await writeAll((await readAll()).filter((s) => s.id !== id));
}

export async function clearSessions(): Promise<void> {
  await browser.storage.local.remove(SESSIONS_KEY);
}

export function buildSessionTitle(message: string): string {
  const trimmed = message.trim();
  const firstLine = trimmed.split(/\n/)[0] ?? trimmed;
  return firstLine.length > 60 ? `${firstLine.slice(0, 60)}…` : firstLine;
}
