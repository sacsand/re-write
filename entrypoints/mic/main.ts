import {
  isMicCommand,
  MIC_CHANNEL,
  type MicEvent,
  type MicEventPayload,
} from '@/lib/mic-protocol';
import { SpeechSession } from '@/lib/speech-recognition';

/**
 * Runs inside a hidden iframe injected into web pages. Speech recognition lives here
 * rather than in the content script so the microphone grant belongs to the extension
 * origin and survives across every site the user visits.
 */

let session: SpeechSession | null = null;

function emit(event: MicEventPayload): void {
  const message = {
    channel: MIC_CHANNEL,
    direction: 'from-mic',
    ...event,
  } as MicEvent;
  window.parent.postMessage(message, '*');
}

function stop(): void {
  session?.stop();
  session = null;
}

window.addEventListener('message', (event) => {
  // Only the embedding page drives this frame.
  if (event.source !== window.parent) return;
  if (!isMicCommand(event.data)) return;

  if (event.data.type === 'stop') {
    stop();
    return;
  }

  stop();
  session = new SpeechSession({
    lang: event.data.lang,
    onTranscript: (final, interim) => emit({ type: 'transcript', final, interim }),
    onError: (message, code) => emit({ type: 'error', message, code }),
    onStateChange: (listening) => emit({ type: 'state', listening }),
  });
  session.start(event.data.seed);
});

emit({ type: 'ready' });
