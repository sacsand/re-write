import { browser } from 'wxt/browser';
import type {
  GenerateRequest,
  GenerateResult,
  HistoryEntry,
  Settings,
} from './types';

export type BackgroundRequest =
  | { type: 'settings:get' }
  | { type: 'settings:set'; patch: Partial<Settings> }
  | { type: 'generate'; payload: GenerateRequest }
  | { type: 'provider:test' }
  | { type: 'history:list'; query?: string; limit?: number }
  | { type: 'history:get'; ids: string[] }
  | { type: 'history:applied'; id: string; applied: string }
  | { type: 'history:pin'; id: string; pinned: boolean }
  | { type: 'history:delete'; id: string }
  | { type: 'history:clear' }
  | { type: 'options:open' };

export interface BackgroundResultMap {
  'settings:get': Settings;
  'settings:set': Settings;
  generate: GenerateResult;
  'provider:test': { model: string; sample: string };
  'history:list': HistoryEntry[];
  'history:get': HistoryEntry[];
  'history:applied': void;
  'history:pin': void;
  'history:delete': void;
  'history:clear': void;
  'options:open': void;
}

export type BackgroundResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/** Messages the background sends down to content scripts. */
export type ContentRequest = { type: 'compose:open' };

export async function sendToBackground<T extends BackgroundRequest['type']>(
  request: Extract<BackgroundRequest, { type: T }>,
): Promise<BackgroundResultMap[T]> {
  const response = (await browser.runtime.sendMessage(
    request,
  )) as BackgroundResponse<BackgroundResultMap[T]> | undefined;

  if (!response) {
    throw new Error('No response from the extension background worker.');
  }
  if (!response.ok) {
    throw new Error(response.error);
  }
  return response.data;
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Something went wrong.';
}
