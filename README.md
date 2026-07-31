# AI Compose Assistant

A Chrome extension that puts an AI writing assistant inside every input field on the web.
Instead of switching to ChatGPT, writing your message there, and pasting it back, you
click the field, type or dictate a rough draft, pick one of the rewritten versions, and it
goes straight into the box.

Works on LinkedIn messages, Gmail, X, Slack, comment boxes and ordinary forms.

## What it does

- **Bubble on focus** — focus any text field and a small AI button appears next to it.
  Or skip the mouse entirely with `Cmd+Shift+K` (`Ctrl+Shift+K` on Windows and Linux).
- **Type or dictate** — a compose window opens, prefilled with whatever is already in the
  field. Hit the microphone and just say what you mean; filler words and missing
  punctuation get cleaned up by the rewrite.
- **Several versions** — one request returns multiple genuinely different takes, not
  synonym swaps. Tone presets (Professional, Friendly, Concise, Persuasive, Fix grammar
  only) are editable, and you can add a one-off instruction like "mention I'm free
  Thursday".
- **Insert for real** — "Use this" replaces the field contents, "Insert at cursor" drops
  the text at your caret. Both work in rich editors, and neither triggers the page's
  Enter-to-send handler.
- **History** — every draft and rewrite is saved locally and searchable. Reuse an old
  message, or tick "Use as context" so the AI can pull facts and voice from an earlier
  conversation while writing the new one.

## Setup

Requires Node 18 or newer.

```bash
pnpm install
pnpm dev
```

`pnpm dev` builds the extension, launches a fresh Chrome profile with it already
installed, and reloads on every save.

To use it in your everyday browser instead:

```bash
pnpm build
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and
select the `output/chrome-mv3` folder — the inner folder, not `output` itself.

### Add an API key

The extension talks directly to an AI provider using your own key. On first install the
options page opens automatically; you can reopen it from the toolbar icon.

1. Pick a provider: OpenAI, Google Gemini, Anthropic Claude or DeepSeek.
2. Paste an API key. The options page links to the right page for each provider.
3. Click **Test connection**. A sample rewrite confirms the key and model are good.

The model name is a free-text field, so a newer model works without waiting for an
extension update. Defaults are `gpt-4o-mini`, `gemini-2.5-flash`,
`claude-3-5-haiku-latest` and `deepseek-v4-flash` — the cheap fast tier of each, which is
the right choice for rewriting a couple of sentences.

DeepSeek is the budget option. It uses the V4 API, and because V4 reasons by default the
adapter sends `thinking: { type: "disabled" }` so a rewrite comes back in a second or two
instead of after a reasoning pass. Use `deepseek-v4-pro` if you want the stronger model.
The old `deepseek-chat` and `deepseek-reasoner` aliases were retired in July 2026 and are
deliberately not offered.

### Turn on the microphone (optional)

Dictation runs inside the extension rather than on the page you are visiting, which means
you approve the microphone once instead of once per website. On the options page, under
**Voice input**, click **Grant**, allow the browser prompt, then use **Test dictation** to
confirm it hears you.

## Verifying changes

```bash
pnpm compile   # typecheck
pnpm smoke     # build, then drive the real extension in a headless Chrome
pnpm build     # production build
pnpm zip       # packaged .zip for the Chrome Web Store
```

`pnpm smoke` is the one to run after touching the content script or the background
worker. It loads the built extension into a throwaway Chrome profile over the DevTools
protocol, serves `playground/`, and drives the actual UI — not a mock — to check that:

- the content script mounts and the service worker starts;
- the bubble appears on a textarea but not on password or read-only fields;
- inserting writes correctly into a textarea, a React-style controlled input (verified by
  a mirror that only updates on a real `input` event) and a rich `contenteditable`;
- multi-line text keeps its line breaks in a rich composer without triggering
  Enter-to-send, and gets flattened in single-line inputs;
- the generation pipeline works with the provider request intercepted, covering the
  request shape, duplicate-variant removal, error text when no key is set, and history
  recording.

`playground/index.html` is also worth opening by hand — it has one of every field type the
extension has to cope with. After that, spot-check LinkedIn messaging, Gmail compose, an X
reply box and Slack, since only real sites exercise their own editors.

## How it is put together

Three isolated pieces that talk over typed messages:

| Piece | File | Responsibility |
| --- | --- | --- |
| Content script | [entrypoints/content.tsx](entrypoints/content.tsx) | Detects editable fields, renders the bubble and compose window in a Shadow DOM, reads and writes the field. Never sees the API key. |
| Background worker | [entrypoints/background.ts](entrypoints/background.ts) | Owns settings, the API key, every network call and the history store. |
| Mic iframe | [entrypoints/mic/main.ts](entrypoints/mic/main.ts) | A hidden extension-origin iframe running speech recognition, streaming transcripts back by `postMessage`. |

Three decisions worth knowing about if you plan to change things:

**Network calls live in the background worker.** A page's Content Security Policy can
block `fetch` from a content script, and putting requests there would also expose the API
key to the page. The content script only ever sends a message.

**Text is written with `execCommand('insertText')`.** Assigning to `.value` is invisible to
React, and mutating a rich editor's DOM directly breaks Quill, Draft.js and Lexical. The
insert path in [lib/target.ts](lib/target.ts) tries `execCommand` first, falls back to a
synthetic paste event, and only then to a direct mutation with the native value setter.
Multi-line text uses `insertLineBreak` between lines rather than a synthetic Enter, so
Slack-style composers don't send the message halfway through.

**The mic lives in an iframe, not the content script.** Microphone permission is bound to
an origin. Running recognition in the page would prompt separately on every site and fail
outright where a `Permissions-Policy` header restricts it. An extension-origin iframe
carrying `allow="microphone"` reuses the single grant from the options page.

## Privacy

Your API key, settings and history are stored in `chrome.storage.local` on this computer
and are never uploaded anywhere. The only outbound requests are to the AI provider you
configured, and they contain your draft, the tone instruction, the page title and
hostname, and any history entries you explicitly mark as context.

Storage is not encrypted. Anyone with access to your browser profile can read the key, the
same as any browser-stored credential. Use a scoped key with a spending limit if that
matters to you.

## Known limits

- Dictation uses the Web Speech API, which needs Chrome or Edge and an internet
  connection. Whisper-based transcription is a natural follow-up for better accuracy.
- Fields inside cross-origin iframes smaller than 320x200 are skipped, since the compose
  window would not fit.
- The extension cannot run on `chrome://` pages, the Chrome Web Store or PDF viewers.
  Chrome blocks all extensions there.
