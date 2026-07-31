import { browser } from 'wxt/browser';
import { getSettings } from './settings';
import type { HistoryEntry } from './types';

const HISTORY_KEY = 'history';

async function readAll(): Promise<HistoryEntry[]> {
  const result = await browser.storage.local.get(HISTORY_KEY);
  const entries = result[HISTORY_KEY];
  return Array.isArray(entries) ? (entries as HistoryEntry[]) : [];
}

async function writeAll(entries: HistoryEntry[]): Promise<void> {
  await browser.storage.local.set({ [HISTORY_KEY]: entries });
}

/** Drops the oldest unpinned entries once the store exceeds the configured limit. */
function enforceLimit(entries: HistoryEntry[], limit: number): HistoryEntry[] {
  if (entries.length <= limit) return entries;
  const pinned = entries.filter((e) => e.pinned);
  const rest = entries.filter((e) => !e.pinned);
  const keep = Math.max(0, limit - pinned.length);
  const kept = new Set(rest.slice(0, keep).map((e) => e.id));
  return entries.filter((e) => e.pinned || kept.has(e.id));
}

function matches(entry: HistoryEntry, needle: string): boolean {
  const haystack = [
    entry.original,
    entry.applied ?? '',
    entry.title ?? '',
    entry.hostname ?? '',
    entry.customInstruction ?? '',
    ...entry.variants.map((v) => v.text),
  ]
    .join('\n')
    .toLowerCase();
  return needle
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export async function listHistory(
  query?: string,
  limit = 100,
): Promise<HistoryEntry[]> {
  const entries = await readAll();
  const filtered = query?.trim() ? entries.filter((e) => matches(e, query)) : entries;
  // Pinned first, then most recent.
  return filtered
    .slice()
    .sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.createdAt - a.createdAt)
    .slice(0, limit);
}

export async function getEntries(ids: string[]): Promise<HistoryEntry[]> {
  if (!ids.length) return [];
  const entries = await readAll();
  const byId = new Map(entries.map((e) => [e.id, e]));
  return ids
    .map((id) => byId.get(id))
    .filter((entry): entry is HistoryEntry => Boolean(entry));
}

export async function addEntry(
  entry: Omit<HistoryEntry, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<HistoryEntry> {
  const settings = await getSettings();
  const now = Date.now();
  const record: HistoryEntry = {
    ...entry,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  };
  const entries = enforceLimit([record, ...(await readAll())], settings.historyLimit);
  await writeAll(entries);
  return record;
}

async function update(
  id: string,
  patch: Partial<HistoryEntry>,
): Promise<void> {
  const entries = await readAll();
  const index = entries.findIndex((e) => e.id === id);
  if (index === -1) return;
  entries[index] = { ...entries[index]!, ...patch, updatedAt: Date.now() };
  await writeAll(entries);
}

export function markApplied(id: string, applied: string): Promise<void> {
  return update(id, { applied });
}

export function setPinned(id: string, pinned: boolean): Promise<void> {
  return update(id, { pinned });
}

export async function removeEntry(id: string): Promise<void> {
  await writeAll((await readAll()).filter((e) => e.id !== id));
}

export async function clearHistory(): Promise<void> {
  await browser.storage.local.remove(HISTORY_KEY);
}
