export type EditableKind = 'input' | 'textarea' | 'contenteditable';

export interface EditableTarget {
  el: HTMLElement;
  kind: EditableKind;
}

export interface SavedSelection {
  start: number;
  end: number;
  range: Range | null;
}

export type InsertMode = 'replace' | 'caret';

/** Text-like input types worth offering AI help on. */
const TEXTUAL_INPUT_TYPES = new Set([
  'text',
  'search',
  'url',
  'email',
  'tel',
  '',
]);

const CONTENTEDITABLE_SELECTOR =
  '[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]';

/** Marks our own shadow host so focus inside the assistant never counts as a target. */
export const UI_HOST_TAG = 'ai-compose-ui';

function isOwnUi(node: Node | null): boolean {
  if (!(node instanceof Element)) return false;
  return Boolean(node.closest(UI_HOST_TAG));
}

export function resolveEditable(node: EventTarget | Node | null): EditableTarget | null {
  if (!(node instanceof Node)) return null;
  const element = node instanceof Element ? node : node.parentElement;
  if (!element || isOwnUi(element)) return null;

  if (element instanceof HTMLTextAreaElement) {
    return isUsable(element) ? { el: element, kind: 'textarea' } : null;
  }

  if (element instanceof HTMLInputElement) {
    const type = element.type.toLowerCase();
    if (!TEXTUAL_INPUT_TYPES.has(type)) return null;
    return isUsable(element) ? { el: element, kind: 'input' } : null;
  }

  const editable = element.closest<HTMLElement>(CONTENTEDITABLE_SELECTOR);
  if (editable && editable.isContentEditable && !isOwnUi(editable)) {
    return isUsable(editable) ? { el: editable, kind: 'contenteditable' } : null;
  }

  return null;
}

function isUsable(el: HTMLElement): boolean {
  if (el.hasAttribute('data-ai-compose-ignore')) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.disabled || el.readOnly) return false;
  }
  const rect = el.getBoundingClientRect();
  // Ignore off-screen or collapsed fields, which are usually hidden machinery.
  return rect.width >= 60 && rect.height >= 14;
}

export function readText(target: EditableTarget): string {
  if (target.kind === 'contenteditable') {
    return contentEditableToText(target.el);
  }
  return (target.el as HTMLInputElement | HTMLTextAreaElement).value;
}

/** Turns a rich editor's DOM into plain text with sane line breaks. */
function contentEditableToText(el: HTMLElement): string {
  const text = (el.innerText ?? el.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n');
  return text.trim() === '' ? '' : text;
}

export function saveSelection(target: EditableTarget): SavedSelection {
  if (target.kind !== 'contenteditable') {
    const field = target.el as HTMLInputElement | HTMLTextAreaElement;
    return {
      start: field.selectionStart ?? field.value.length,
      end: field.selectionEnd ?? field.value.length,
      range: null,
    };
  }

  const selection = window.getSelection();
  const range =
    selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const inside = range && target.el.contains(range.commonAncestorContainer);
  return { start: 0, end: 0, range: inside ? range.cloneRange() : null };
}

/** React and friends only notice value changes made through the prototype setter. */
function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  const prototype =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  if (setter) {
    setter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function insertIntoValueField(
  target: EditableTarget,
  text: string,
  mode: InsertMode,
  saved: SavedSelection | null,
): boolean {
  const field = target.el as HTMLInputElement | HTMLTextAreaElement;
  // Single-line inputs cannot hold newlines, so flatten them.
  const payload = target.kind === 'input' ? text.replace(/\s*\n+\s*/g, ' ') : text;
  const value = field.value;

  const start =
    mode === 'replace' ? 0 : Math.min(saved?.start ?? value.length, value.length);
  const end =
    mode === 'replace' ? value.length : Math.min(saved?.end ?? start, value.length);

  field.focus({ preventScroll: true });
  field.setSelectionRange(start, end);

  // execCommand keeps the page's own undo stack and event sequence intact.
  if (document.execCommand('insertText', false, payload)) return true;

  setNativeValue(field, value.slice(0, start) + payload + value.slice(end));
  const caret = start + payload.length;
  field.setSelectionRange(caret, caret);
  return true;
}

function selectForInsert(
  el: HTMLElement,
  mode: InsertMode,
  saved: SavedSelection | null,
): void {
  const selection = window.getSelection();
  if (!selection) return;
  selection.removeAllRanges();

  const range = document.createRange();
  if (mode === 'replace') {
    range.selectNodeContents(el);
  } else if (saved?.range && el.contains(saved.range.commonAncestorContainer)) {
    selection.addRange(saved.range);
    return;
  } else {
    range.selectNodeContents(el);
    range.collapse(false);
  }
  selection.addRange(range);
}

/** Rich editors accept a paste far more reliably than a programmatic mutation. */
function pasteInto(el: HTMLElement, text: string): boolean {
  const before = el.innerHTML;
  const data = new DataTransfer();
  data.setData('text/plain', text);
  const pasted = el.dispatchEvent(
    new ClipboardEvent('paste', {
      clipboardData: data,
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );
  // A handled paste is cancelled by the editor; otherwise check for a real change.
  return !pasted || el.innerHTML !== before;
}

function insertIntoContentEditable(
  target: EditableTarget,
  text: string,
  mode: InsertMode,
  saved: SavedSelection | null,
): boolean {
  const el = target.el;
  el.focus({ preventScroll: true });
  selectForInsert(el, mode, saved);

  const before = el.innerHTML;
  const lines = text.split('\n');
  let commandWorked = true;

  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      // insertLineBreak avoids the host's Enter-to-send keyboard handler.
      document.execCommand('insertLineBreak');
    }
    if (line) {
      commandWorked = document.execCommand('insertText', false, line) && commandWorked;
    }
  }

  if (commandWorked && el.innerHTML !== before) return true;

  // Quill, Draft.js and Lexical sometimes swallow execCommand; paste is the fallback.
  selectForInsert(el, mode, saved);
  if (pasteInto(el, text)) return true;

  if (mode === 'replace') {
    el.textContent = text;
    el.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }),
    );
    return true;
  }
  return false;
}

export function applyText(
  target: EditableTarget,
  text: string,
  mode: InsertMode,
  saved: SavedSelection | null,
): boolean {
  if (!target.el.isConnected) return false;
  try {
    return target.kind === 'contenteditable'
      ? insertIntoContentEditable(target, text, mode, saved)
      : insertIntoValueField(target, text, mode, saved);
  } catch {
    return false;
  }
}

/** A short human label for the field, used as context in the prompt. */
export function describeTarget(target: EditableTarget): string {
  const el = target.el;
  const candidates: (string | null | undefined)[] = [
    el.getAttribute('aria-label'),
    el.getAttribute('placeholder'),
    el.getAttribute('data-placeholder'),
    el.getAttribute('title'),
  ];

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labels = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent)
      .filter(Boolean);
    candidates.push(labels.join(' '));
  }

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    candidates.push(el.labels?.[0]?.textContent, el.name);
  }

  const role = el.getAttribute('role');
  if (role === 'textbox' || role === 'combobox') candidates.push('message box');

  const found = candidates.find((value) => value && value.trim().length > 1);
  return (found ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
}
