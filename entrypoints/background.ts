import { defineBackground } from 'wxt/utils/define-background';
import { browser } from 'wxt/browser';
import {
  addEntry,
  clearHistory,
  getEntries,
  listHistory,
  markApplied,
  removeEntry,
  setPinned,
} from '@/lib/history';
import { generateVariants, testProvider } from '@/lib/llm';
import type {
  BackgroundRequest,
  BackgroundResponse,
  ContentRequest,
} from '@/lib/messaging';
import { toErrorMessage } from '@/lib/messaging';
import { getSettings, saveSettings } from '@/lib/settings';
import type { GenerateResult } from '@/lib/types';

async function handle(request: BackgroundRequest): Promise<unknown> {
  switch (request.type) {
    case 'settings:get':
      return getSettings();

    case 'settings:set':
      return saveSettings(request.patch);

    case 'generate': {
      const settings = await getSettings();
      const contextEntries = await getEntries(request.payload.contextEntryIds ?? []);
      const variants = await generateVariants(
        settings,
        request.payload,
        contextEntries,
      );

      const result: GenerateResult = {
        variants,
        provider: settings.provider,
        model: settings.providers[settings.provider].model,
      };

      if (settings.saveHistory) {
        let hostname: string | undefined;
        try {
          hostname = request.payload.url
            ? new URL(request.payload.url).hostname
            : undefined;
        } catch {
          // A missing hostname only affects search and display.
        }
        const entry = await addEntry({
          original: request.payload.text,
          variants,
          toneId: request.payload.toneId,
          customInstruction: request.payload.customInstruction,
          url: request.payload.url,
          hostname,
          title: request.payload.pageTitle,
          provider: settings.provider,
          model: result.model,
        });
        result.historyId = entry.id;
      }
      return result;
    }

    case 'provider:test':
      return testProvider(await getSettings());

    case 'history:list':
      return listHistory(request.query, request.limit);

    case 'history:get':
      return getEntries(request.ids);

    case 'history:applied':
      return markApplied(request.id, request.applied);

    case 'history:pin':
      return setPinned(request.id, request.pinned);

    case 'history:delete':
      return removeEntry(request.id);

    case 'history:clear':
      return clearHistory();

    case 'options:open':
      return browser.runtime.openOptionsPage();
  }
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener(
    (
      message: unknown,
      _sender,
      sendResponse: (response: BackgroundResponse<unknown>) => void,
    ) => {
      const request = message as BackgroundRequest;
      if (!request?.type) return false;

      handle(request)
        .then((data) => sendResponse({ ok: true, data }))
        .catch((error) => sendResponse({ ok: false, error: toErrorMessage(error) }));

      // Keeps the message channel open for the async work above.
      return true;
    },
  );

  browser.commands.onCommand.addListener(async (command) => {
    if (command !== 'open-compose') return;
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    const message: ContentRequest = { type: 'compose:open' };
    try {
      // Broadcast to every frame; only the one holding a focused field reacts.
      await browser.tabs.sendMessage(tab.id, message);
    } catch {
      // No content script on this page (chrome:// pages, the web store, PDFs).
    }
  });

  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') {
      void browser.runtime.openOptionsPage();
    }
  });
});
