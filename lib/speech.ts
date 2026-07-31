import { browser } from 'wxt/browser';
import {
  isMicEvent,
  MIC_CHANNEL,
  type MicCommand,
} from './mic-protocol';

export interface MicBridgeHandlers {
  onTranscript: (final: string, interim: string) => void;
  onError: (message: string, code: string) => void;
  onStateChange: (listening: boolean) => void;
}

/**
 * Talks to the hidden mic iframe from the content script.
 *
 * The iframe is created on first use and carries allow="microphone" so the page
 * delegates its microphone policy to our extension origin, which already holds the
 * grant from the options page.
 */
export class MicBridge {
  private iframe: HTMLIFrameElement | null = null;
  private ready = false;
  private pending: MicCommand | null = null;
  private listening = false;

  constructor(private readonly handlers: MicBridgeHandlers) {
    window.addEventListener('message', this.onMessage);
  }

  private onMessage = (event: MessageEvent) => {
    if (!this.iframe || event.source !== this.iframe.contentWindow) return;
    if (!isMicEvent(event.data)) return;

    switch (event.data.type) {
      case 'ready':
        this.ready = true;
        if (this.pending) {
          this.post(this.pending);
          this.pending = null;
        }
        break;
      case 'transcript':
        this.handlers.onTranscript(event.data.final, event.data.interim);
        break;
      case 'state':
        this.listening = event.data.listening;
        this.handlers.onStateChange(event.data.listening);
        break;
      case 'error':
        this.listening = false;
        this.handlers.onError(event.data.message, event.data.code);
        break;
    }
  };

  private ensureFrame(): void {
    if (this.iframe) return;
    const iframe = document.createElement('iframe');
    iframe.src = browser.runtime.getURL('/mic.html');
    iframe.allow = 'microphone';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('tabindex', '-1');
    iframe.style.cssText =
      'position:fixed;top:0;left:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;z-index:-1;';
    (document.body ?? document.documentElement).append(iframe);
    this.iframe = iframe;
  }

  private post(command: MicCommand): void {
    this.iframe?.contentWindow?.postMessage(command, '*');
  }

  start(lang: string, seed: string): void {
    this.ensureFrame();
    const command: MicCommand = {
      channel: MIC_CHANNEL,
      direction: 'to-mic',
      type: 'start',
      lang,
      seed,
    };
    if (this.ready) {
      this.post(command);
    } else {
      this.pending = command;
    }
  }

  stop(): void {
    this.pending = null;
    if (!this.listening && !this.iframe) return;
    this.post({ channel: MIC_CHANNEL, direction: 'to-mic', type: 'stop' });
  }

  destroy(): void {
    this.stop();
    window.removeEventListener('message', this.onMessage);
    this.iframe?.remove();
    this.iframe = null;
    this.ready = false;
  }
}
