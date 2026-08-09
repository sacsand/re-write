import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import type { ContentRequest } from '@/lib/messaging';
import { isSiteEnabled } from '@/lib/settings';
import {
  applyText,
  describeTarget,
  readText,
  resolveEditable,
  saveSelection,
  UI_HOST_TAG,
  type EditableTarget,
  type InsertMode,
  type SavedSelection,
} from '@/lib/target';
import { useResolvedTheme } from '@/lib/ui';
import { useSettings } from '@/lib/use-settings';
import { Bubble } from './Bubble';
import { ComposeModal } from './ComposeModal';

interface ComposeState {
  target: EditableTarget;
  saved: SavedSelection;
  draft: string;
  description: string;
}

function isInsideOwnUi(event: Event): boolean {
  const path = event.composedPath?.() ?? [];
  return path.some(
    (node) =>
      node instanceof Element && node.tagName.toLowerCase() === UI_HOST_TAG,
  );
}

/** `event.target` is retargeted to the shadow host when focus lands inside a page's
 * own shadow DOM (e.g. LinkedIn's messaging overlay). composedPath()[0] is the real node. */
function focusedNode(event: FocusEvent): EventTarget | null {
  return event.composedPath?.()[0] ?? event.target;
}

/** `document.activeElement` stops at a shadow host too, so walk down to the real focus. */
function deepActiveElement(): Element | null {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

export function ContentApp() {
  const { settings } = useSettings();
  const [target, setTarget] = useState<EditableTarget | null>(null);
  const [compose, setCompose] = useState<ComposeState | null>(null);

  // Survives blur so the keyboard shortcut still knows which field to work on.
  const lastTarget = useRef<EditableTarget | null>(null);
  const composeOpen = useRef(false);
  composeOpen.current = compose !== null;

  const enabled = Boolean(settings && isSiteEnabled(settings, location.hostname));
  const theme = useResolvedTheme(settings?.theme ?? 'system');

  const openCompose = useCallback((candidate?: EditableTarget | null) => {
    const chosen = candidate ?? lastTarget.current;
    if (!chosen?.el.isConnected) return;
    setCompose({
      target: chosen,
      saved: saveSelection(chosen),
      draft: readText(chosen),
      description: describeTarget(chosen),
    });
  }, []);

  // Handing focus back keeps the caret where it was and the bubble on screen.
  const closeCompose = useCallback(() => {
    setCompose((current) => {
      if (current?.target.el.isConnected) current.target.el.focus({ preventScroll: true });
      return null;
    });
  }, []);

  useEffect(() => {
    if (!enabled) {
      setTarget(null);
      setCompose(null);
      return;
    }

    let clearTimer: ReturnType<typeof setTimeout> | undefined;

    const adopt = (candidate: EditableTarget | null) => {
      if (!candidate) return;
      clearTimeout(clearTimer);
      lastTarget.current = candidate;
      setTarget(candidate);
    };

    const onFocusIn = (event: FocusEvent) => {
      // Focus moving into our own popup must not drop the page field.
      if (isInsideOwnUi(event)) {
        clearTimeout(clearTimer);
        return;
      }
      adopt(resolveEditable(focusedNode(event)));
    };

    const onFocusOut = () => {
      if (composeOpen.current) return;
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => setTarget(null), 160);
    };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    adopt(resolveEditable(deepActiveElement()));

    return () => {
      clearTimeout(clearTimer);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
    };
  }, [enabled]);

  // Drop the bubble if the field is torn out of the DOM by the host app.
  useEffect(() => {
    if (!target) return;
    const interval = setInterval(() => {
      if (!target.el.isConnected) setTarget(null);
    }, 1000);
    return () => clearInterval(interval);
  }, [target]);

  useEffect(() => {
    const listener = (message: unknown) => {
      if ((message as ContentRequest)?.type !== 'compose:open') return;
      // The shortcut is broadcast to every frame; only the focused one should react.
      if (!enabled || !document.hasFocus()) return;
      openCompose(target ?? lastTarget.current);
    };
    browser.runtime.onMessage.addListener(listener);
    return () => browser.runtime.onMessage.removeListener(listener);
  }, [enabled, openCompose, target]);

  // Click-away closes the popup, but clicking back into the field does not.
  useEffect(() => {
    if (!compose) return;
    const onPointerDown = (event: PointerEvent) => {
      if (isInsideOwnUi(event)) return;
      const path = event.composedPath?.() ?? [];
      if (path.includes(compose.target.el)) return;
      closeCompose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [compose, closeCompose]);

  const handleApply = useCallback(
    (text: string, mode: InsertMode) => {
      if (!compose) return false;
      return applyText(compose.target, text, mode, compose.saved);
    },
    [compose],
  );

  if (!settings || !enabled) return null;

  return (
    <div className={theme === 'dark' ? 'ac-root dark' : 'ac-root'}>
      {settings.showBubble && target && !compose && (
        <Bubble
          key={`${target.el.tagName}-${target.el.className}`}
          anchorEl={target.el}
          onOpen={() => openCompose(target)}
        />
      )}

      {compose && (
        <ComposeModal
          settings={settings}
          anchorEl={compose.target.el}
          fieldDescription={compose.description}
          initialDraft={compose.draft}
          onClose={closeCompose}
          onApply={handleApply}
        />
      )}
    </div>
  );
}
