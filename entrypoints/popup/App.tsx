import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { HistoryItem } from '@/components/HistoryItem';
import {
  CheckIcon,
  CopyIcon,
  SettingsIcon,
  SparkleIcon,
} from '@/components/icons';
import { Button, ErrorNote, IconButton, Spinner, TextInput, Toggle } from '@/components/ui';
import { sendToBackground, toErrorMessage } from '@/lib/messaging';
import { hasApiKey, isSiteEnabled, PROVIDER_LABELS } from '@/lib/settings';
import type { HistoryEntry } from '@/lib/types';
import { useCopyToClipboard, useResolvedTheme } from '@/lib/ui';
import { useSettings } from '@/lib/use-settings';

export default function App() {
  const { settings, update } = useSettings();
  const theme = useResolvedTheme(settings?.theme ?? 'system');
  const [hostname, setHostname] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shortcut, setShortcut] = useState('Cmd+Shift+K');
  const { copiedKey, copy } = useCopyToClipboard();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    void browser.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => {
        if (!tab?.url) return;
        try {
          setHostname(new URL(tab.url).hostname);
        } catch {
          setHostname(null);
        }
      });

    void browser.commands?.getAll().then((commands) => {
      const found = commands.find((command) => command.name === 'open-compose');
      if (found?.shortcut) setShortcut(found.shortcut);
    });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      sendToBackground({ type: 'history:list', query, limit: 25 })
        .then(setEntries)
        .catch((cause) => setError(toErrorMessage(cause)));
    }, query ? 180 : 0);
    return () => clearTimeout(timer);
  }, [query]);

  const refresh = () =>
    sendToBackground({ type: 'history:list', query, limit: 25 })
      .then(setEntries)
      .catch((cause) => setError(toErrorMessage(cause)));

  if (!settings) {
    return (
      <div className="grid h-48 place-items-center bg-canvas">
        <Spinner className="text-ink-muted" />
      </div>
    );
  }

  const siteEnabled = hostname ? isSiteEnabled(settings, hostname) : true;
  const configured = hasApiKey(settings);

  const toggleSite = (enabled: boolean) => {
    if (!hostname) return;
    const bare = hostname.replace(/^www\./, '');
    void update({
      disabledSites: enabled
        ? settings.disabledSites.filter((site) => site !== bare)
        : [...settings.disabledSites, bare],
    });
  };

  return (
    <div className="flex max-h-[560px] flex-col bg-canvas text-ink">
      <header className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <div className="grid size-7 place-items-center rounded-lg bg-accent text-on-accent">
          <SparkleIcon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-base leading-tight font-bold tracking-tight">AI Compose</p>
          <p className="truncate text-xs text-ink-muted">
            {configured
              ? `${PROVIDER_LABELS[settings.provider]} · ${settings.providers[settings.provider].model}`
              : 'No API key yet'}
          </p>
        </div>
        <IconButton
          label="Settings"
          onClick={() => void browser.runtime.openOptionsPage()}
        >
          <SettingsIcon className="size-4" />
        </IconButton>
      </header>

      {/* Skipped entirely when empty, otherwise it renders as a bare bordered strip. */}
      {(!configured || hostname) && (
        <div className="space-y-2.5 border-b border-line px-3 py-2.5">
          {!configured && (
            <ErrorNote>
              Add an API key to start rewriting.{' '}
              <button
                type="button"
                className="font-medium underline underline-offset-2"
                onClick={() => void browser.runtime.openOptionsPage()}
              >
                Open settings
              </button>
            </ErrorNote>
          )}

          {hostname && (
            <Toggle
              checked={siteEnabled && settings.enabled}
              onChange={toggleSite}
              label={`Enabled on ${hostname.replace(/^www\./, '')}`}
              description={
                settings.enabled
                  ? `Focus a field and press ${shortcut}`
                  : 'Turned off everywhere in settings'
              }
            />
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        <TextInput
          value={query}
          placeholder="Search your history"
          onChange={(event) => setQuery(event.target.value)}
        />

        {error && <ErrorNote onDismiss={() => setError(null)}>{error}</ErrorNote>}

        {!entries && (
          <div className="grid place-items-center py-6">
            <Spinner className="text-ink-muted" />
          </div>
        )}

        {entries?.length === 0 && (
          <p className="py-6 text-center text-sm text-ink-muted">
            {query
              ? 'Nothing matches that search.'
              : 'Rewrites you generate on any page show up here.'}
          </p>
        )}

        {entries && entries.length > 0 && (
          <ul className="space-y-1.5">
            {entries.map((entry) => {
              const body = entry.applied || entry.variants[0]?.text || entry.original;
              return (
                <HistoryItem
                  key={entry.id}
                  entry={entry}
                  onPin={(pinned) =>
                    void sendToBackground({ type: 'history:pin', id: entry.id, pinned }).then(
                      refresh,
                    )
                  }
                  onDelete={() =>
                    void sendToBackground({ type: 'history:delete', id: entry.id }).then(
                      refresh,
                    )
                  }
                  actions={
                    <Button size="sm" onClick={() => void copy(body, entry.id)}>
                      {copiedKey === entry.id ? (
                        <CheckIcon className="size-3.5 text-positive" />
                      ) : (
                        <CopyIcon className="size-3.5" />
                      )}
                      {copiedKey === entry.id ? 'Copied' : 'Copy'}
                    </Button>
                  }
                />
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
