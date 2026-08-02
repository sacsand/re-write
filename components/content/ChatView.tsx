import { useEffect, useRef, useState } from 'react';
import { ArrowRightIcon, CloseIcon, SparkleIcon } from '@/components/icons';
import { Button, ErrorNote, IconButton, Spinner, TextArea } from '@/components/ui';
import { useAnchor } from '@/lib/anchor';
import { sendToBackground, toErrorMessage } from '@/lib/messaging';
import type { ChatMessage, ChatSession, Settings } from '@/lib/types';
import { cn, MOD_KEY } from '@/lib/ui';

const MODAL_WIDTH = 460;

export function ChatView({
  settings,
  anchorEl,
  initialSession,
  onClose,
}: {
  settings: Settings;
  anchorEl: HTMLElement;
  initialSession?: ChatSession;
  onClose: () => void;
}) {
  const [floating, setFloating] = useState<HTMLElement | null>(null);
  const { x, y, maxHeight, ready } = useAnchor(anchorEl, floating, {
    placement: 'bottom-start',
    gap: 8,
    constrainHeight: true,
  });

  const [session, setSession] = useState<ChatSession | undefined>(initialSession);
  const [messages, setMessages] = useState<ChatMessage[]>(initialSession?.messages ?? []);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loading]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;

    setLoading(true);
    setError(null);
    setInput('');

    try {
      const result = await sendToBackground({
        type: 'sessions:chat',
        payload: {
          sessionId: session?.id,
          message: text,
        },
      });
      setSession((prev) =>
        prev && prev.id === result.sessionId
          ? { ...prev, summary: result.summary, messages: [...prev.messages, { role: 'user', text, createdAt: Date.now() }, { role: 'assistant', text: result.reply, createdAt: Date.now() }] }
          : prev,
      );
      setMessages((prev) => [
        ...prev,
        { role: 'user', text, createdAt: Date.now() },
        { role: 'assistant', text: result.reply, createdAt: Date.now() },
      ]);
    } catch (cause) {
      setError(toErrorMessage(cause));
      setInput(text);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={setFloating}
      role="dialog"
      aria-label="AI Chat"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      className={cn(
        'ac-pop-in pointer-events-auto fixed flex flex-col overflow-hidden rounded-2xl',
        'bg-canvas/95 text-ink shadow-xl ring-1 ring-line-strong',
        !ready && 'invisible',
      )}
      style={{
        left: x,
        top: y,
        width: `min(${MODAL_WIDTH}px, calc(100vw - 24px))`,
        maxHeight: maxHeight ?? undefined,
      }}
    >
      <header className="flex items-center gap-2 border-b border-line px-3 py-2">
        <SparkleIcon className="size-4 text-ink" />
        <div className="min-w-0 flex-1">
          <p className="text-base leading-tight font-bold tracking-tight">Chat</p>
          <p className="truncate text-xs leading-tight text-ink-muted">
            {session?.title || 'New session'}
          </p>
        </div>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon className="size-4" />
        </IconButton>
      </header>

      <div
        ref={scrollRef}
        className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3"
      >
        {messages.length === 0 && (
          <p className="py-8 text-center text-sm text-ink-muted">
            Start a conversation. You can later use it as context when rewriting text.
          </p>
        )}
        {messages.map((message, index) => (
          <div
            key={index}
            className={cn(
              'max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed whitespace-pre-line',
              message.role === 'user'
                ? 'ml-auto bg-accent text-on-accent'
                : 'bg-inset text-ink ring-1 ring-line',
            )}
          >
            {message.text}
          </div>
        ))}
        {loading && (
          <div className="flex w-full justify-start">
            <div className="rounded-2xl bg-inset px-3 py-2 text-ink ring-1 ring-line">
              <Spinner className="size-4 text-ink-muted" />
            </div>
          </div>
        )}
        {error && <ErrorNote onDismiss={() => setError(null)}>{error}</ErrorNote>}
      </div>

      <div className="border-t border-line p-3">
        <div className="flex items-end gap-2">
          <TextArea
            ref={inputRef}
            rows={2}
            value={input}
            placeholder="Ask something..."
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                void send();
              }
            }}
            className="min-h-0 flex-1"
          />
          <Button
            variant="primary"
            onClick={() => void send()}
            disabled={loading || !input.trim()}
            className="size-9 shrink-0 p-0"
          >
            {loading ? <Spinner /> : <ArrowRightIcon className="size-5" />}
          </Button>
        </div>
        <p className="mt-1 text-center text-xs text-ink-faint">
          {MOD_KEY}+Enter to send · uses {settings.providers[settings.provider].model}
        </p>
      </div>
    </div>
  );
}
