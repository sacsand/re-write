import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Card,
  ErrorNote,
  Field,
  IconButton,
  Select,
  Spinner,
  TextArea,
  TextInput,
  Toggle,
} from '@/components/ui';
import {
  CheckIcon,
  LinkIcon,
  MicIcon,
  PencilIcon,
  PlusIcon,
  SparkleIcon,
  StopIcon,
  TrashIcon,
} from '@/components/icons';
import { sendToBackground, toErrorMessage } from '@/lib/messaging';
import {
  PROVIDER_KEY_URLS,
  PROVIDER_LABELS,
  PROVIDER_MODELS,
} from '@/lib/settings';
import {
  isSpeechSupported,
  SpeechSession,
  joinTranscript,
} from '@/lib/speech-recognition';
import { SPEECH_LANGUAGES } from '@/lib/languages';
import type { ContextProfile, ProviderId, ThemePreference, Tone } from '@/lib/types';
import { cn, useResolvedTheme } from '@/lib/ui';
import { useSettings } from '@/lib/use-settings';

export default function App() {
  const { settings, update } = useSettings();
  const theme = useResolvedTheme(settings?.theme ?? 'system');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  if (!settings) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <Spinner className="size-6 text-ink-muted" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto max-w-3xl space-y-6 px-6 py-14">
        <header className="flex items-center gap-3 pb-2">
          <div className="grid size-11 place-items-center rounded-2xl bg-accent text-on-accent">
            <SparkleIcon className="size-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">AI Compose Assistant</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Write, dictate and rephrase inside any input field on the web.
            </p>
          </div>
        </header>

        <ProviderCard settings={settings} update={update} />
        <RewriteCard settings={settings} update={update} />
        <VoiceCard settings={settings} update={update} />
        <BehaviorCard settings={settings} update={update} />
        <HistoryCard settings={settings} update={update} />
        <SessionsCard settings={settings} update={update} />
        <ContextProfilesCard />

        <footer className="pb-6 text-center text-xs text-ink-faint">
          Your API key, history and chat sessions stay on this computer. Nothing is sent
          anywhere except directly to the AI provider you choose.
        </footer>
      </div>
    </div>
  );
}

type SectionProps = ReturnType<typeof useSettings> & {
  settings: NonNullable<ReturnType<typeof useSettings>['settings']>;
};

function ProviderCard({ settings, update }: SectionProps) {
  const [revealed, setRevealed] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const provider = settings.provider;
  const config = settings.providers[provider];

  const setProviderConfig = (patch: { apiKey?: string; model?: string }) =>
    update({
      providers: {
        ...settings.providers,
        [provider]: { ...config, ...patch },
      },
    });

  const runTest = async () => {
    setTesting(true);
    setTestError(null);
    setTestResult(null);
    try {
      const result = await sendToBackground({ type: 'provider:test' });
      setTestResult(result.sample);
    } catch (error) {
      setTestError(toErrorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card
      title="AI provider"
      description="Bring your own API key. Requests go straight from your browser to the provider."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Provider">
          <Select
            value={provider}
            onChange={(event) =>
              update({ provider: event.target.value as ProviderId })
            }
          >
            {(Object.keys(PROVIDER_LABELS) as ProviderId[]).map((id) => (
              <option key={id} value={id}>
                {PROVIDER_LABELS[id]}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Model"
          hint="Free text, so newer models work without updating the extension."
        >
          <TextInput
            list="model-suggestions"
            value={config.model}
            placeholder="Model name"
            onChange={(event) => setProviderConfig({ model: event.target.value })}
          />
          <datalist id="model-suggestions">
            {PROVIDER_MODELS[provider].map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
        </Field>
      </div>

      <Field
        label={`${PROVIDER_LABELS[provider]} API key`}
        hint={
          <a
            className="inline-flex items-center gap-1 text-ink underline decoration-line-strong underline-offset-2 transition hover:decoration-ink"
            href={PROVIDER_KEY_URLS[provider]}
            target="_blank"
            rel="noreferrer"
          >
            <LinkIcon className="size-3.5" />
            Get a key from {PROVIDER_LABELS[provider]}
          </a>
        }
      >
        <div className="flex gap-2">
          <TextInput
            type={revealed ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            placeholder="Paste your key"
            value={config.apiKey}
            onChange={(event) => setProviderConfig({ apiKey: event.target.value })}
          />
          <Button onClick={() => setRevealed((value) => !value)}>
            {revealed ? 'Hide' : 'Show'}
          </Button>
        </div>
      </Field>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={runTest} disabled={testing || !config.apiKey}>
          {testing ? <Spinner /> : <CheckIcon className="size-4" />}
          Test connection
        </Button>
        {testResult && (
          <p className="text-xs text-positive">Working. Sample rewrite: “{testResult}”</p>
        )}
      </div>
      {testError && <ErrorNote onDismiss={() => setTestError(null)}>{testError}</ErrorNote>}
    </Card>
  );
}

function RewriteCard({ settings, update }: SectionProps) {
  const updateTone = (id: string, patch: Partial<Tone>) =>
    update({
      tones: settings.tones.map((tone) =>
        tone.id === id ? { ...tone, ...patch } : tone,
      ),
    });

  const addTone = () =>
    update({
      tones: [
        ...settings.tones,
        {
          id: `tone-${Date.now().toString(36)}`,
          label: 'New tone',
          instruction: 'Describe how the rewrite should sound.',
        },
      ],
    });

  const removeTone = (id: string) => {
    const tones = settings.tones.filter((tone) => tone.id !== id);
    if (!tones.length) return;
    update({
      tones,
      defaultToneId:
        settings.defaultToneId === id ? tones[0]!.id : settings.defaultToneId,
    });
  };

  return (
    <Card
      title="Rewriting"
      description="Tones show up as one-click buttons in the compose window."
      actions={
        <Button size="sm" onClick={addTone}>
          <PlusIcon className="size-4" />
          Add tone
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Versions per rewrite">
          <Select
            value={String(settings.variantCount)}
            onChange={(event) =>
              update({ variantCount: Number(event.target.value) })
            }
          >
            {[1, 2, 3, 4, 5].map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Default tone">
          <Select
            value={settings.defaultToneId}
            onChange={(event) => update({ defaultToneId: event.target.value })}
          >
            {settings.tones.map((tone) => (
              <option key={tone.id} value={tone.id}>
                {tone.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <ul className="space-y-2">
        {settings.tones.map((tone) => (
          <li
            key={tone.id}
            className="rounded-xl bg-inset p-3 ring-1 ring-line"
          >
            <div className="flex items-center gap-2">
              <TextInput
                className="h-8 font-medium"
                value={tone.label}
                onChange={(event) => updateTone(tone.id, { label: event.target.value })}
              />
              <IconButton
                label={`Delete ${tone.label}`}
                disabled={settings.tones.length <= 1}
                onClick={() => removeTone(tone.id)}
              >
                <TrashIcon className="size-4" />
              </IconButton>
            </div>
            <TextArea
              className="mt-2 text-xs"
              rows={2}
              value={tone.instruction}
              onChange={(event) =>
                updateTone(tone.id, { instruction: event.target.value })
              }
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

type MicState = 'unknown' | 'granted' | 'prompt' | 'denied';

function VoiceCard({ settings, update }: SectionProps) {
  const [micState, setMicState] = useState<MicState>('unknown');
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const sessionRef = useRef<SpeechSession | null>(null);
  const supported = useMemo(isSpeechSupported, []);

  useEffect(() => {
    let active = true;
    void navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((status) => {
        if (!active) return;
        setMicState(status.state as MicState);
        status.onchange = () => setMicState(status.state as MicState);
      })
      .catch(() => setMicState('unknown'));
    return () => {
      active = false;
      sessionRef.current?.stop();
    };
  }, []);

  const grant = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The grant is what matters; release the device straight away.
      stream.getTracks().forEach((track) => track.stop());
      setMicState('granted');
    } catch {
      setMicState('denied');
      setError(
        'Chrome blocked the microphone. Click the icon at the left of the address bar on this page and allow the microphone, then reload.',
      );
    }
  };

  const toggleTest = () => {
    if (listening) {
      sessionRef.current?.stop();
      sessionRef.current = null;
      return;
    }
    setError(null);
    setTranscript('');
    const session = new SpeechSession({
      lang: settings.speechLang,
      onTranscript: (final, interim) => setTranscript(joinTranscript(final, interim)),
      onError: (message) => setError(message),
      onStateChange: setListening,
    });
    sessionRef.current = session;
    session.start();
  };

  return (
    <Card
      title="Voice input"
      description="Dictation runs inside the extension, so you grant the microphone once instead of on every website."
    >
      {!supported && (
        <ErrorNote>
          This browser does not support the Web Speech API. Dictation needs Chrome or Edge.
        </ErrorNote>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Dictation language">
          <Select
            value={settings.speechLang}
            onChange={(event) => update({ speechLang: event.target.value })}
          >
            {SPEECH_LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Microphone access">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex h-9 flex-1 items-center gap-2 rounded-lg px-3 text-sm ring-1',
                micState === 'granted'
                  ? 'bg-positive-soft text-positive ring-positive/25'
                  : 'bg-inset text-ink-muted ring-line',
              )}
            >
              <MicIcon className="size-4" />
              {micState === 'granted' ? 'Granted' : 'Not granted yet'}
            </span>
            {micState !== 'granted' && <Button onClick={grant}>Grant</Button>}
          </div>
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={listening ? 'danger' : 'secondary'}
          onClick={toggleTest}
          disabled={!supported}
          className={listening ? 'ac-recording' : undefined}
        >
          {listening ? <StopIcon className="size-4" /> : <MicIcon className="size-4" />}
          {listening ? 'Stop test' : 'Test dictation'}
        </Button>
        {transcript && <p className="flex-1 text-sm text-ink-muted">“{transcript}”</p>}
      </div>

      {error && <ErrorNote onDismiss={() => setError(null)}>{error}</ErrorNote>}
    </Card>
  );
}

function BehaviorCard({ settings, update }: SectionProps) {
  const [site, setSite] = useState('');

  const addSite = () => {
    const value = site.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (!value || settings.disabledSites.includes(value)) {
      setSite('');
      return;
    }
    void update({ disabledSites: [...settings.disabledSites, value] });
    setSite('');
  };

  return (
    <Card title="Behaviour" description="Where and how the in-page assistant appears.">
      <div className="space-y-3">
        <Toggle
          checked={settings.enabled}
          onChange={(value) => update({ enabled: value })}
          label="Enable on web pages"
          description="Turn off to hide the assistant everywhere without uninstalling."
        />
        <Toggle
          checked={settings.showBubble}
          onChange={(value) => update({ showBubble: value })}
          label="Show the floating bubble"
          description="With this off, open the compose window with the keyboard shortcut instead."
        />
      </div>

      <Field
        label="Theme"
        hint="Applies to the compose window, popup and this page."
      >
        <Select
          value={settings.theme}
          onChange={(event) =>
            update({ theme: event.target.value as ThemePreference })
          }
        >
          <option value="system">Match system</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </Select>
      </Field>

      <Field
        label="Disabled sites"
        hint="Subdomains are covered too, so adding example.com also disables app.example.com."
      >
        <div className="flex gap-2">
          <TextInput
            value={site}
            placeholder="example.com"
            onChange={(event) => setSite(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addSite();
              }
            }}
          />
          <Button onClick={addSite}>Add</Button>
        </div>
        {settings.disabledSites.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2">
            {settings.disabledSites.map((entry) => (
              <li
                key={entry}
                className="inline-flex items-center gap-1.5 rounded-full bg-inset py-1 pr-1.5 pl-3 text-xs text-ink ring-1 ring-line"
              >
                {entry}
                <IconButton
                  label={`Re-enable ${entry}`}
                  className="size-5"
                  onClick={() =>
                    update({
                      disabledSites: settings.disabledSites.filter((s) => s !== entry),
                    })
                  }
                >
                  <TrashIcon className="size-3" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Field>
    </Card>
  );
}

function HistoryCard({ settings, update }: SectionProps) {
  const [status, setStatus] = useState<string | null>(null);

  const exportHistory = async () => {
    const entries = await sendToBackground({ type: 'history:list', limit: 5000 });
    const blob = new Blob([JSON.stringify(entries, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ai-compose-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus(`Exported ${entries.length} entries.`);
  };

  const clear = async () => {
    if (!confirm('Delete all saved drafts and rewrites? This cannot be undone.')) return;
    await sendToBackground({ type: 'history:clear' });
    setStatus('History cleared.');
  };

  return (
    <Card
      title="History"
      description="Past drafts stay on this computer so you can reuse them or feed them back in as context."
    >
      <Toggle
        checked={settings.saveHistory}
        onChange={(value) => update({ saveHistory: value })}
        label="Save drafts and rewrites"
      />

      <Field label="Keep at most">
        <Select
          value={String(settings.historyLimit)}
          onChange={(event) => update({ historyLimit: Number(event.target.value) })}
        >
          {[50, 100, 200, 500, 1000].map((limit) => (
            <option key={limit} value={limit}>
              {limit} entries
            </option>
          ))}
        </Select>
      </Field>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={exportHistory}>Export as JSON</Button>
        <Button variant="danger" onClick={clear}>
          <TrashIcon className="size-4" />
          Clear history
        </Button>
        {status && <p className="text-xs text-ink-muted">{status}</p>}
      </div>
    </Card>
  );
}


function SessionsCard({ settings, update }: SectionProps) {
  const [status, setStatus] = useState<string | null>(null);

  const clear = async () => {
    if (!confirm('Delete all saved chat sessions? This cannot be undone.')) return;
    await sendToBackground({ type: 'sessions:clear' });
    setStatus('Sessions cleared.');
  };

  return (
    <Card
      title="Chat sessions"
      description="Quick chats inside the extension become context you can attach to any rewrite."
    >
      <Toggle
        checked={settings.saveSessions}
        onChange={(value) => update({ saveSessions: value })}
        label="Save chat sessions"
      />

      <Field label="Keep at most">
        <Select
          value={String(settings.sessionsLimit)}
          onChange={(event) => update({ sessionsLimit: Number(event.target.value) })}
        >
          {[25, 50, 100, 200, 500].map((limit) => (
            <option key={limit} value={limit}>
              {limit} sessions
            </option>
          ))}
        </Select>
      </Field>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="danger" onClick={clear}>
          <TrashIcon className="size-4" />
          Clear sessions
        </Button>
        {status && <p className="text-xs text-ink-muted">{status}</p>}
      </div>
    </Card>
  );
}


function ContextProfilesCard() {
  const [profiles, setProfiles] = useState<ContextProfile[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');

  const load = useCallback(async () => {
    try {
      setError(null);
      setProfiles(await sendToBackground({ type: 'context-profiles:list' }));
    } catch (cause) {
      setError(toErrorMessage(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) {
      setError('Give the profile a title and some content.');
      return;
    }
    setError(null);
    await sendToBackground({
      type: 'context-profiles:add',
      profile: { title: trimmedTitle, content: trimmedContent },
    });
    setTitle('');
    setContent('');
    setStatus('Profile saved.');
    await load();
  };

  const remove = async (id: string) => {
    await sendToBackground({ type: 'context-profiles:delete', id });
    if (editingId === id) setEditingId(null);
    await load();
  };

  const startEdit = (profile: ContextProfile) => {
    setError(null);
    setEditingId(profile.id);
    setDraftTitle(profile.title);
    setDraftContent(profile.content);
  };

  const cancelEdit = () => setEditingId(null);

  const saveEdit = async (id: string) => {
    const trimmedTitle = draftTitle.trim();
    const trimmedContent = draftContent.trim();
    if (!trimmedTitle || !trimmedContent) {
      setError('Give the profile a title and some content.');
      return;
    }
    setError(null);
    const patch = { title: trimmedTitle, content: trimmedContent };
    try {
      await sendToBackground({ type: 'context-profiles:update', id, patch });
      setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      setEditingId(null);
    } catch (cause) {
      setError(toErrorMessage(cause));
    }
  };

  return (
    <Card
      title="Context profiles"
      description="Save reference text you can attach to any rewrite. Each profile appears as a box you can toggle on in the compose window."
    >
      {error && <ErrorNote onDismiss={() => setError(null)}>{error}</ErrorNote>}

      <div className="space-y-3">
        <Field label="New profile title">
          <TextInput
            value={title}
            placeholder="e.g. Product launch details"
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label="Profile content">
          <TextArea
            rows={4}
            value={content}
            placeholder="Paste facts, style notes, previous emails, or anything the AI should know."
            onChange={(event) => setContent(event.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={add}>
            <PlusIcon className="size-4" />
            Add profile
          </Button>
          {status && <p className="text-xs text-ink-muted">{status}</p>}
        </div>
      </div>

      {profiles.length > 0 && (
        <ul className="mt-4 space-y-2">
          {profiles.map((profile) =>
            editingId === profile.id ? (
              <li
                key={profile.id}
                className="rounded-xl bg-inset p-3 ring-1 ring-line"
              >
                <TextInput
                  className="h-8 font-medium"
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                />
                <TextArea
                  className="mt-2 text-xs"
                  rows={4}
                  value={draftContent}
                  onChange={(event) => setDraftContent(event.target.value)}
                />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <Button size="sm" onClick={cancelEdit}>
                    Cancel
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => void saveEdit(profile.id)}>
                    <CheckIcon className="size-4" />
                    Save
                  </Button>
                </div>
              </li>
            ) : (
              <li
                key={profile.id}
                className="rounded-xl bg-inset p-3 ring-1 ring-line"
              >
                <div className="flex items-center gap-2">
                  <span className="flex-1 truncate font-medium text-ink">
                    {profile.title || 'Untitled'}
                  </span>
                  <IconButton
                    label={`Edit ${profile.title}`}
                    onClick={() => startEdit(profile)}
                  >
                    <PencilIcon className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`Delete ${profile.title}`}
                    onClick={() => void remove(profile.id)}
                  >
                    <TrashIcon className="size-4" />
                  </IconButton>
                </div>
                <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs text-ink-muted">
                  {profile.content}
                </p>
              </li>
            ),
          )}
        </ul>
      )}
    </Card>
  );
}
