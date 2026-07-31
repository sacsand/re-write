import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloseIcon,
  HistoryIcon,
  MicIcon,
  RefreshIcon,
  SettingsIcon,
  SparkleIcon,
  StopIcon,
} from '@/components/icons';
import { Button, ErrorNote, IconButton, Spinner, TextArea } from '@/components/ui';
import { useAnchor } from '@/lib/anchor';
import { sendToBackground, toErrorMessage } from '@/lib/messaging';
import { MicBridge } from '@/lib/speech';
import { joinTranscript } from '@/lib/speech-recognition';
import type { InsertMode } from '@/lib/target';
import type { HistoryEntry, Settings, Variant } from '@/lib/types';
import { cn, MOD_KEY, useCopyToClipboard } from '@/lib/ui';
import { HistoryPanel } from './HistoryPanel';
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
  const [variants, setVariants] = useState<Variant[]>([]);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'compose' | 'history'>('compose');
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
        'bg-slate-50 text-slate-900 shadow-2xl shadow-black/25 ring-1 ring-black/10',
        'dark:bg-slate-900 dark:text-slate-100 dark:ring-white/10',
        !ready && 'invisible',
      )}
      style={{
        left: x,
        top: y,
        width: `min(${MODAL_WIDTH}px, calc(100vw - 24px))`,
        maxHeight: maxHeight ?? undefined,
      }}
    >
      <header className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <SparkleIcon className="text-brand-600 dark:text-brand-400 size-4" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-tight font-semibold">AI Compose</p>
          <p className="truncate text-[11px] leading-tight text-slate-500 dark:text-slate-400">
            {fieldDescription || location.hostname}
          </p>
        </div>
        <IconButton
          label={view === 'history' ? 'Back to writing' : 'History'}
          onClick={() => setView(view === 'history' ? 'compose' : 'history')}
          className={
            view === 'history'
              ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300'
              : undefined
          }
        >
          <HistoryIcon className="size-4" />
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
              className={cn('pb-9 text-[13px]', listening && 'ring-red-400 dark:ring-red-500')}
            />
            <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
              {listening && (
                <span className="text-[11px] font-medium text-red-600 dark:text-red-400">
                  Listening…
                </span>
              )}
              <button
                type="button"
                onClick={toggleMic}
                aria-label={listening ? 'Stop dictating' : 'Dictate'}
                title={listening ? 'Stop dictating' : 'Dictate'}
                className={cn(
                  'grid size-7 place-items-center rounded-full transition',
                  listening
                    ? 'ac-recording bg-red-600 text-white hover:bg-red-700'
                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600',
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

          <div className="flex flex-wrap gap-1">
            {settings.tones.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setToneId(item.id)}
                title={item.instruction}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-medium transition',
                  item.id === toneId
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600',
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
              className="text-brand-600 dark:text-brand-400 text-[11px] font-medium hover:underline"
            >
              + Add a specific instruction
            </button>
          )}

          {context.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Context:
              </span>
              {context.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => toggleContext(entry)}
                  title="Remove from context"
                  className="bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200 inline-flex max-w-40 items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                >
                  <span className="truncate">
                    {(entry.applied || entry.original).slice(0, 40)}
                  </span>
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

          <p className="text-center text-[10px] text-slate-400 dark:text-slate-500">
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
