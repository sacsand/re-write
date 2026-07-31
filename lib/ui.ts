import { useEffect, useState } from 'react';
import type { ThemePreference } from './types';

export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(' ');
}

/** Resolves 'system' against the OS setting and keeps following it while mounted. */
export function useResolvedTheme(preference: ThemePreference): 'light' | 'dark' {
  const [systemDark, setSystemDark] = useState(
    () => globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  );

  useEffect(() => {
    const query = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query) return;
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }, []);

  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference;
}

const IS_MAC = /mac/i.test(
  (navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    '',
);

export const MOD_KEY = IS_MAC ? 'Cmd' : 'Ctrl';
export const OPEN_SHORTCUT = `${MOD_KEY}+Shift+K`;

export function relativeTime(timestamp: number): string {
  const seconds = Math.round((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function useCopyToClipboard(resetAfter = 1600) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (copiedKey == null) return;
    const timer = setTimeout(() => setCopiedKey(null), resetAfter);
    return () => clearTimeout(timer);
  }, [copiedKey, resetAfter]);

  const copy = async (text: string, key = 'default') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard can be blocked by permissions policy; fall back to a temp textarea.
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopiedKey(key);
  };

  return { copiedKey, copy };
}
