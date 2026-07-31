/** postMessage contract between the content script and the hidden mic iframe. */

export const MIC_CHANNEL = 'ai-compose-mic';

export type MicCommand =
  | { channel: typeof MIC_CHANNEL; direction: 'to-mic'; type: 'start'; lang: string; seed: string }
  | { channel: typeof MIC_CHANNEL; direction: 'to-mic'; type: 'stop' };

export type MicEvent =
  | { channel: typeof MIC_CHANNEL; direction: 'from-mic'; type: 'ready' }
  | { channel: typeof MIC_CHANNEL; direction: 'from-mic'; type: 'state'; listening: boolean }
  | {
      channel: typeof MIC_CHANNEL;
      direction: 'from-mic';
      type: 'transcript';
      final: string;
      interim: string;
    }
  | {
      channel: typeof MIC_CHANNEL;
      direction: 'from-mic';
      type: 'error';
      message: string;
      code: string;
    };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A mic event without the envelope fields, so senders only describe the payload. */
export type MicEventPayload = DistributiveOmit<MicEvent, 'channel' | 'direction'>;

export function isMicEvent(data: unknown): data is MicEvent {
  const message = data as Partial<MicEvent> | null;
  return message?.channel === MIC_CHANNEL && message.direction === 'from-mic';
}

export function isMicCommand(data: unknown): data is MicCommand {
  const message = data as Partial<MicCommand> | null;
  return message?.channel === MIC_CHANNEL && message.direction === 'to-mic';
}
