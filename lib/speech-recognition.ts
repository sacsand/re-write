/**
 * Thin wrapper over the Web Speech API.
 *
 * Only usable from an extension page (options page or the mic iframe): the microphone
 * grant is bound to the chrome-extension:// origin, so running it there means the user
 * approves once instead of once per website.
 */

interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  0: SpeechAlternative;
}
interface SpeechResultList {
  length: number;
  [index: number]: SpeechResult;
}
interface SpeechResultEvent extends Event {
  resultIndex: number;
  results: SpeechResultList;
}
interface SpeechErrorEvent extends Event {
  error: string;
  message?: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getConstructor(): SpeechRecognitionCtor | undefined {
  const scope = globalThis as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

export function isSpeechSupported(): boolean {
  return Boolean(getConstructor());
}

export function describeSpeechError(code: string, fallback?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access is blocked. Open the extension options and grant microphone access, then try again.';
    case 'audio-capture':
      return 'No microphone was found. Check that one is connected and selected in your system settings.';
    case 'network':
      return 'Speech recognition needs an internet connection and could not reach the service.';
    case 'no-speech':
      return 'Nothing was picked up. Check your microphone level and try again.';
    case 'language-not-supported':
      return 'That dictation language is not supported. Pick another one in options.';
    case 'aborted':
      return 'Dictation stopped.';
    default:
      return fallback || `Dictation failed (${code}).`;
  }
}

export interface SpeechSessionOptions {
  lang: string;
  /** Called with the full transcript so far, plus whatever is still being recognised. */
  onTranscript: (final: string, interim: string) => void;
  onError: (message: string, code: string) => void;
  onStateChange: (listening: boolean) => void;
}

export class SpeechSession {
  private recognition: SpeechRecognitionLike | null = null;
  private finalText = '';
  private stopping = false;
  private restarts = 0;
  private startedAt = 0;

  constructor(private readonly options: SpeechSessionOptions) {}

  get transcript(): string {
    return this.finalText;
  }

  start(seed = ''): void {
    const Ctor = getConstructor();
    if (!Ctor) {
      this.options.onError(
        'This browser has no speech recognition support. Chrome and Edge do.',
        'unsupported',
      );
      return;
    }
    if (this.recognition) return;

    this.finalText = seed;
    this.stopping = false;
    this.restarts = 0;
    this.spawn(Ctor);
  }

  private spawn(Ctor: SpeechRecognitionCtor): void {
    const recognition = new Ctor();
    recognition.lang = this.options.lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    this.startedAt = Date.now();

    recognition.onstart = () => this.options.onStateChange(true);

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]!;
        const chunk = result[0].transcript;
        if (result.isFinal) {
          this.finalText = joinTranscript(this.finalText, chunk);
        } else {
          interim += chunk;
        }
      }
      this.options.onTranscript(this.finalText, interim.trim());
    };

    recognition.onerror = (event) => {
      // Silence gaps are normal during dictation; the end handler restarts us.
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      this.stopping = true;
      this.options.onError(describeSpeechError(event.error, event.message), event.error);
    };

    recognition.onend = () => {
      this.recognition = null;
      // Chrome ends the session on its own after a pause. Restart while the user is
      // still holding the mic open, with a guard against a hot crash loop.
      const ranBriefly = Date.now() - this.startedAt < 500;
      if (!this.stopping && this.restarts < 50 && !ranBriefly) {
        this.restarts += 1;
        this.spawn(Ctor);
        return;
      }
      this.options.onStateChange(false);
    };

    this.recognition = recognition;
    try {
      recognition.start();
    } catch (error) {
      this.recognition = null;
      this.options.onStateChange(false);
      this.options.onError(
        error instanceof Error ? error.message : 'Could not start dictation.',
        'start-failed',
      );
    }
  }

  stop(): void {
    this.stopping = true;
    const recognition = this.recognition;
    this.recognition = null;
    recognition?.stop();
    this.options.onStateChange(false);
  }
}

/** Joins recognised chunks with a single space, keeping sentence spacing sane. */
export function joinTranscript(existing: string, addition: string): string {
  const left = existing.trimEnd();
  const right = addition.trim();
  if (!left) return right;
  if (!right) return left;
  return `${left} ${right}`;
}
