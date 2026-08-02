import { browser } from 'wxt/browser';
import type { ContextProfile } from './types';

const PROFILES_KEY = 'contextProfiles';

async function readAll(): Promise<ContextProfile[]> {
  const result = await browser.storage.local.get(PROFILES_KEY);
  const profiles = result[PROFILES_KEY];
  return Array.isArray(profiles) ? (profiles as ContextProfile[]) : [];
}

async function writeAll(profiles: ContextProfile[]): Promise<void> {
  await browser.storage.local.set({ [PROFILES_KEY]: profiles });
}

export async function listProfiles(): Promise<ContextProfile[]> {
  const profiles = await readAll();
  return profiles
    .slice()
    .sort(
      (a, b) =>
        Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.updatedAt - a.updatedAt,
    );
}

export async function getProfiles(ids: string[]): Promise<ContextProfile[]> {
  if (!ids.length) return [];
  const profiles = await readAll();
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return ids
    .map((id) => byId.get(id))
    .filter((profile): profile is ContextProfile => Boolean(profile));
}

export async function addProfile(
  profile: Omit<ContextProfile, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<ContextProfile> {
  const now = Date.now();
  const record: ContextProfile = {
    ...profile,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  };
  await writeAll([record, ...(await readAll())]);
  return record;
}

export async function updateProfile(
  id: string,
  patch: Partial<ContextProfile>,
): Promise<void> {
  const profiles = await readAll();
  const index = profiles.findIndex((p) => p.id === id);
  if (index === -1) return;
  profiles[index] = { ...profiles[index]!, ...patch, updatedAt: Date.now() };
  await writeAll(profiles);
}

export async function removeProfile(id: string): Promise<void> {
  await writeAll((await readAll()).filter((p) => p.id !== id));
}

export async function clearProfiles(): Promise<void> {
  await browser.storage.local.remove(PROFILES_KEY);
}
