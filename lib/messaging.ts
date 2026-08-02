import { browser } from 'wxt/browser';
import type {
  ChatRequest,
  ChatResult,
  ChatSession,
  ContextProfile,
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
  | { type: 'sessions:list'; query?: string; limit?: number }
  | { type: 'sessions:get'; ids: string[] }
  | { type: 'sessions:chat'; payload: ChatRequest }
  | { type: 'sessions:pin'; id: string; pinned: boolean }
  | { type: 'sessions:delete'; id: string }
  | { type: 'sessions:clear' }
  | { type: 'context-profiles:list' }
  | { type: 'context-profiles:get'; ids: string[] }
  | { type: 'context-profiles:add'; profile: Omit<ContextProfile, 'id' | 'createdAt' | 'updatedAt'> }
  | { type: 'context-profiles:update'; id: string; patch: Partial<ContextProfile> }
  | { type: 'context-profiles:delete'; id: string }
  | { type: 'context-profiles:clear' }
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
  'sessions:list': ChatSession[];
  'sessions:get': ChatSession[];
  'sessions:chat': ChatResult;
  'sessions:pin': void;
  'sessions:delete': void;
  'sessions:clear': void;
  'context-profiles:list': ContextProfile[];
  'context-profiles:get': ContextProfile[];
  'context-profiles:add': ContextProfile;
  'context-profiles:update': void;
  'context-profiles:delete': void;
  'context-profiles:clear': void;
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
