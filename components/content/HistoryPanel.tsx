import { useCallback, useEffect, useState } from 'react';
import { HistoryItem } from '@/components/HistoryItem';
import { Button, ErrorNote, Spinner, TextInput } from '@/components/ui';
import { sendToBackground, toErrorMessage } from '@/lib/messaging';
import type { HistoryEntry } from '@/lib/types';

export function HistoryPanel({
  contextIds,
  onToggleContext,
  onReuse,
  onInsert,
}: {
  contextIds: string[];
  onToggleContext: (entry: HistoryEntry) => void;
  onReuse: (text: string) => void;
  onInsert: (text: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (search: string) => {
    try {
      setError(null);
      setEntries(await sendToBackground({ type: 'history:list', query: search, limit: 60 }));
    } catch (cause) {
      setError(toErrorMessage(cause));
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(query), query ? 180 : 0);
    return () => clearTimeout(timer);
  }, [query, load]);

  const remove = async (id: string) => {
    await sendToBackground({ type: 'history:delete', id });
    void load(query);
  };

  const pin = async (id: string, pinned: boolean) => {
    await sendToBackground({ type: 'history:pin', id, pinned });
    void load(query);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <TextInput
        autoFocus
        value={query}
        placeholder="Search past drafts and messages"
        onChange={(event) => setQuery(event.target.value)}
      />

      {error && <ErrorNote>{error}</ErrorNote>}

      {!entries && (
        <div className="grid flex-1 place-items-center py-8">
          <Spinner className="text-brand-600" />
        </div>
      )}

      {entries?.length === 0 && (
        <p className="px-1 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {query
            ? 'Nothing matches that search.'
            : 'Nothing here yet. Rewrites you generate get saved automatically.'}
        </p>
      )}

      {entries && entries.length > 0 && (
        <ul className="scrollbar-thin min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {entries.map((entry) => {
            const body = entry.applied || entry.variants[0]?.text || entry.original;
            const referenced = contextIds.includes(entry.id);
            return (
              <HistoryItem
                key={entry.id}
                entry={entry}
                selected={referenced}
                onPin={(pinned) => void pin(entry.id, pinned)}
                onDelete={() => void remove(entry.id)}
                actions={
                  <>
                    <Button size="sm" variant="primary" onClick={() => onInsert(body)}>
                      Insert
                    </Button>
                    <Button size="sm" onClick={() => onReuse(body)}>
                      Edit again
                    </Button>
                    <Button
                      size="sm"
                      variant={referenced ? 'primary' : 'ghost'}
                      onClick={() => onToggleContext(entry)}
                    >
                      {referenced ? 'Referenced' : 'Use as context'}
                    </Button>
                  </>
                }
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
