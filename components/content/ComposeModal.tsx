import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChatBubbleIcon,
  CloseIcon,
  HistoryIcon,
  MicIcon,
  RefreshIcon,
  SettingsIcon,
  SparkleIcon,
  StopIcon,
} from '@/components/icons';
import { Button, ErrorNote, FOCUS_RING, IconButton, Spinner, TextArea } from '@/components/ui';
import { useAnchor } from '@/lib/anchor';
import { sendToBackground, toErrorMessage } from '@/lib/messaging';
import { MicBridge } from '@/lib/speech';
import { joinTranscript } from '@/lib/speech-recognition';
import type { InsertMode } from '@/lib/target';
import type { ChatSession, ContextProfile, HistoryEntry, Settings, Variant } from '@/lib/types';
import { cn, MOD_KEY, useCopyToClipboard } from '@/lib/ui';
import { ChatView } from './ChatView';
import { HistoryPanel } from './HistoryPanel';
import { ProfilePicker } from './ProfilePicker';
import { SessionsPanel } from './SessionsPanel';
import { VariantCard } from './VariantCard';

const MODAL_WIDTH = 460;

export function ComposeModal({
  settings,
  anchorEl,
  fieldDescription,
  initialDraft,
  onClose,
  onApply,
}: {
  settings: Settings;
  anchorEl: HTMLElement;
  fieldDescription: string;
  initialDraft: string;
  onClose: () => void;
  onApply: (text: string, mode: InsertMode) => boolean;
}) {
  const [floating, setFloating] = useState<HTMLElement | null>(null);
  const { x, y, maxHeight, ready } = useAnchor(anchorEl, floating, {
    placement: 'bottom-start',
    gap: 8,
    constrainHeight: true,
  });

  const [draft, setDraft] = useState(initialDraft);
  const [toneId, setToneId] = useState(settings.defaultToneId);
  const [instruction, setInstruction] = useState('');
  const [showInstruction, setShowInstruction] = useState(false);
  const [context, setContext] = useState<HistoryEntry[]>([]);
  const [sessionContext, setSessionContext] = useState<ChatSession[]>([]);
  const [profileContext, setProfileContext] = useState<ContextProfile[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'compose' | 'history' | 'sessions' | 'chat'>('compose');
  const [chatSession, setChatSession] = useState<ChatSession | undefined>(undefined);
  const [listening, setListening] = useState(false);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const micRef = useRef<MicBridge | null>(null);
  const { copiedKey, copy } = useCopyToClipboard();

  const tone = useMemo(
    () => settings.tones.find((t) => t.id === toneId),
    [settings.tones, toneId],
  );

  useEffect(() => {
    textAreaRef.current?.focus();
    const length = textAreaRef.current?.value.length ?? 0;
    textAreaRef.current?.setSelectionRange(length, length);
  }, []);

  useEffect(() => () => micRef.current?.destroy(), []);

  const getMic = () => {
    micRef.current ??= new MicBridge({
      onTranscript: (final, interim) => setDraft(joinTranscript(final, interim)),
      onError: (message) => {
        setError(message);
        setListening(false);
      },
      onStateChange: setListening,
    });
    return micRef.current;
  };

  const toggleMic = () => {
    if (listening) {
      getMic().stop();
      setListening(false);
      return;
    }
    setError(null);
    // Seed with the current draft so dictation appends rather than replaces.
    getMic().start(settings.speechLang, draftRef.current);
    setListening(true);
  };

  const generate = async () => {
    const text = draftRef.current.trim();
    if (!text || loading) return;
    if (listening) {
      getMic().stop();
      setListening(false);
    }

    setLoading(true);
    setError(null);
    try {
      const result = await sendToBackground({
        type: 'generate',
        payload: {
          text,
          toneId,
          customInstruction: instruction.trim() || undefined,
          contextEntryIds: context.map((entry) => entry.id),
          contextSessionIds: sessionContext.map((session) => session.id),
          contextProfileIds: profileContext.map((profile) => profile.id),
          fieldDescription,
          pageTitle: document.title,
          url: location.href,
        },
      });
      setVariants(result.variants);
      setHistoryId(result.historyId ?? null);
      setView('compose');
    } catch (cause) {
      setError(toErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  };

  const apply = (text: string, mode: InsertMode) => {
    const inserted = onApply(text, mode);
    if (!inserted) {
      setError(
        'Could not write into that field. Copy the text instead and paste it manually.',
      );
      return;
    }
    if (historyId) {
      void sendToBackground({ type: 'history:applied', id: historyId, applied: text });
    }
    onClose();
  };

  const toggleContext = (entry: HistoryEntry) =>
    setContext((prev) =>
      prev.some((item) => item.id === entry.id)
        ? prev.filter((item) => item.id !== entry.id)
        : [...prev, entry],
    );

  const toggleSessionContext = (session: ChatSession) =>
    setSessionContext((prev) =>
      prev.some((item) => item.id === session.id)
        ? prev.filter((item) => item.id !== session.id)
        : [...prev, session],
    );

  const toggleProfileContext = (profile: ContextProfile) =>
    setProfileContext((prev) =>
      prev.some((item) => item.id === profile.id)
        ? prev.filter((item) => item.id !== profile.id)
        : [...prev, profile],
    );

  if (view === 'chat') {
    return (
      <ChatView
        settings={settings}
        anchorEl={anchorEl}
        initialSession={chatSession}
        onClose={() => setView('sessions')}
      />
    );
  }

  return (
    <div
      ref={setFloating}
      role="dialog"
      aria-label="AI Compose"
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
          <p className="text-base leading-tight font-bold tracking-tight">AI Compose</p>
          <p className="truncate text-xs leading-tight text-ink-muted">
            {fieldDescription || location.hostname}
          </p>
        </div>
        <IconButton
          label={view === 'history' ? 'Back to writing' : 'History'}
          onClick={() => setView(view === 'history' ? 'compose' : 'history')}
          className={
            view === 'history' ? 'bg-accent text-on-accent hover:bg-accent' : undefined
          }
        >
          <HistoryIcon className="size-4" />
        </IconButton>
        <IconButton
          label={view === 'sessions' ? 'Back to writing' : 'Chat sessions'}
          onClick={() => setView(view === 'sessions' ? 'compose' : 'sessions')}
          className={
            view === 'sessions' ? 'bg-accent text-on-accent hover:bg-accent' : undefined
          }
        >
          <ChatBubbleIcon className="size-4" />
        </IconButton>
        <IconButton
          label="Settings"
          onClick={() => void sendToBackground({ type: 'options:open' })}
        >
          <SettingsIcon className="size-4" />
        </IconButton>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon className="size-4" />
        </IconButton>
      </header>

      {view === 'history' ? (
        <HistoryPanel
          contextIds={context.map((entry) => entry.id)}
          onToggleContext={toggleContext}
          onReuse={(text) => {
            setDraft(text);
            setView('compose');
            textAreaRef.current?.focus();
          }}
          onInsert={(text) => apply(text, 'replace')}
        />
      ) : view === 'sessions' ? (
        <SessionsPanel
          contextIds={sessionContext.map((session) => session.id)}
          onToggleContext={toggleSessionContext}
          onOpenChat={(session) => {
            setChatSession(session);
            setView('chat');
          }}
        />
      ) : (
        <div className="scrollbar-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
          <div className="relative">
            <TextArea
              ref={textAreaRef}
              rows={4}
              value={draft}
              placeholder="Type a rough draft, or hit the mic and just say it."
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  void generate();
                }
              }}
              className={cn('pb-9 text-base', listening && 'ring-2 ring-danger')}
            />
            <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
              {listening && (
                <span className="text-xs font-medium text-danger">Listening…</span>
              )}
              <button
                type="button"
                onClick={toggleMic}
                aria-label={listening ? 'Stop dictating' : 'Dictate'}
                title={listening ? 'Stop dictating' : 'Dictate'}
                className={cn(
                  'grid size-7 place-items-center rounded-full transition',
                  FOCUS_RING,
                  listening
                    ? 'ac-recording bg-danger text-canvas hover:opacity-90'
                    : 'bg-inset text-ink-muted ring-1 ring-line hover:text-ink',
                )}
              >
                {listening ? (
                  <StopIcon className="size-3.5" />
                ) : (
                  <MicIcon className="size-3.5" />
                )}
              </button>
            </div>
          </div>

          <ProfilePicker
            selectedIds={profileContext.map((profile) => profile.id)}
            onToggle={toggleProfileContext}
          />

          <div className="flex flex-wrap gap-1">
            {settings.tones.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setToneId(item.id)}
                title={item.instruction}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-medium tracking-tight transition',
                  FOCUS_RING,
                  item.id === toneId
                    ? 'bg-accent text-on-accent'
                    : 'text-ink-muted ring-1 ring-line hover:bg-inset hover:text-ink',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {showInstruction ? (
            <TextArea
              rows={2}
              autoFocus
              value={instruction}
              placeholder="Anything specific? e.g. mention I am free Thursday, keep it under 3 lines"
              onChange={(event) => setInstruction(event.target.value)}
              className="text-xs"
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowInstruction(true)}
              className={cn(
                'text-xs font-medium text-ink underline decoration-line-strong underline-offset-2 transition hover:decoration-ink',
                FOCUS_RING,
              )}
            >
              + Add a specific instruction
            </button>
          )}

          {(context.length > 0 || sessionContext.length > 0 || profileContext.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-ink-muted">Context:</span>
              {context.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => toggleContext(entry)}
                  title="Remove from context"
                  className={cn(
                    'inline-flex max-w-40 items-center gap-1 rounded-full bg-inset px-2 py-0.5 text-xs text-ink ring-1 ring-line',
                    FOCUS_RING,
                  )}
                >
                  <span className="truncate">
                    {(entry.applied || entry.original).slice(0, 40)}
                  </span>
                  <CloseIcon className="size-3 shrink-0" />
                </button>
              ))}
              {sessionContext.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => toggleSessionContext(session)}
                  title="Remove from context"
                  className={cn(
                    'inline-flex max-w-40 items-center gap-1 rounded-full bg-inset px-2 py-0.5 text-xs text-ink ring-1 ring-line',
                    FOCUS_RING,
                  )}
                >
                  <span className="truncate">{session.title.slice(0, 40)}</span>
                  <CloseIcon className="size-3 shrink-0" />
                </button>
              ))}
              {profileContext.map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => toggleProfileContext(profile)}
                  title="Remove from context"
                  className={cn(
                    'inline-flex max-w-40 items-center gap-1 rounded-full bg-inset px-2 py-0.5 text-xs text-ink ring-1 ring-line',
                    FOCUS_RING,
                  )}
                >
                  <span className="truncate">{profile.title.slice(0, 40)}</span>
                  <CloseIcon className="size-3 shrink-0" />
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              onClick={() => void generate()}
              disabled={loading || !draft.trim()}
              className="flex-1"
            >
              {loading ? <Spinner /> : <SparkleIcon className="size-4" />}
              {variants.length ? 'Rewrite again' : 'Rephrase with AI'}
            </Button>
            {variants.length > 0 && !loading && (
              <IconButton label="Regenerate" onClick={() => void generate()}>
                <RefreshIcon className="size-4" />
              </IconButton>
            )}
          </div>

          <p className="text-center text-xs text-ink-faint">
            {tone?.label} · {settings.variantCount} version
            {settings.variantCount === 1 ? '' : 's'} · {MOD_KEY}+Enter to run
          </p>

          {error && <ErrorNote onDismiss={() => setError(null)}>{error}</ErrorNote>}

          {variants.length > 0 && (
            <ul className="space-y-2 pt-1">
              {variants.map((variant, index) => (
                <VariantCard
                  key={`${variant.label}-${index}`}
                  variant={variant}
                  copied={copiedKey === String(index)}
                  onCopy={() => void copy(variant.text, String(index))}
                  onReplace={() => apply(variant.text, 'replace')}
                  onInsertAtCaret={() => apply(variant.text, 'caret')}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
