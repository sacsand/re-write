import { useCallback, useEffect, useState } from 'react';
import { ChatBubbleIcon, PinIcon, TrashIcon } from '@/components/icons';
import { Button, ErrorNote, IconButton, Spinner, TextInput } from '@/components/ui';
import { sendToBackground, toErrorMessage } from '@/lib/messaging';
import type { ChatSession } from '@/lib/types';
import { cn, relativeTime } from '@/lib/ui';

export function SessionsPanel({
  contextIds,
  onToggleContext,
  onOpenChat,
}: {
  contextIds: string[];
  onToggleContext: (session: ChatSession) => void;
  onOpenChat: (session?: ChatSession) => void;
}) {
  const [query, setQuery] = useState('');
  const [sessions, setSessions] = useState<ChatSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (search: string) => {
    try {
      setError(null);
      setSessions(await sendToBackground({ type: 'sessions:list', query: search, limit: 60 }));
    } catch (cause) {
      setError(toErrorMessage(cause));
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(query), query ? 180 : 0);
    return () => clearTimeout(timer);
  }, [query, load]);

  const remove = async (id: string) => {
    await sendToBackground({ type: 'sessions:delete', id });
    void load(query);
  };

  const pin = async (id: string, pinned: boolean) => {
    await sendToBackground({ type: 'sessions:pin', id, pinned });
    void load(query);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <div className="flex items-center gap-2">
        <TextInput
          autoFocus
          value={query}
          placeholder="Search chat sessions"
          onChange={(event) => setQuery(event.target.value)}
          className="flex-1"
        />
        <Button variant="primary" onClick={() => onOpenChat()}>
          <ChatBubbleIcon className="size-4" />
          New chat
        </Button>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      {!sessions && (
        <div className="grid flex-1 place-items-center py-8">
          <Spinner className="text-ink-muted" />
        </div>
      )}

      {sessions?.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <p className="text-sm text-ink-muted">
            {query ? 'Nothing matches that search.' : 'No chat sessions yet.'}
          </p>
          {!query && (
            <Button variant="primary" onClick={() => onOpenChat()}>
              Start a chat
            </Button>
          )}
        </div>
      )}

      {sessions && sessions.length > 0 && (
        <ul className="scrollbar-thin min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {sessions.map((session) => {
            const referenced = contextIds.includes(session.id);
            return (
              <li
                key={session.id}
                className={cn(
                  'group rounded-xl p-2.5 ring-1 transition',
                  referenced
                    ? 'bg-inset ring-line-strong'
                    : 'bg-panel shadow-sm ring-line hover:ring-line-strong',
                )}
              >
                <div className="mb-1 flex items-center gap-2 text-xs text-ink-muted">
                  <span className="truncate font-medium">
                    {session.title || 'Untitled session'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0">{relativeTime(session.updatedAt)}</span>
                  <span className="ml-auto flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                    <IconButton
                      label={session.pinned ? 'Unpin' : 'Pin'}
                      className="size-6"
                      onClick={() => void pin(session.id, !session.pinned)}
                    >
                      <PinIcon filled={session.pinned} className="size-3.5" />
                    </IconButton>
                    <IconButton
                      label="Delete"
                      className="size-6"
                      onClick={() => void remove(session.id)}
                    >
                      <TrashIcon className="size-3.5" />
                    </IconButton>
                  </span>
                </div>

                <p className="line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-ink">
                  {session.summary || 'No summary yet.'}
                </p>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button size="sm" onClick={() => onOpenChat(session)}>
                    Open
                  </Button>
                  <Button
                    size="sm"
                    variant={referenced ? 'primary' : 'ghost'}
                    onClick={() => onToggleContext(session)}
                  >
                    {referenced ? 'Referenced' : 'Use as context'}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
