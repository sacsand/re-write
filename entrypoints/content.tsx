import ReactDOM from 'react-dom/client';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { defineContentScript } from 'wxt/utils/define-content-script';
import '@/assets/tailwind.css';
import { ContentApp } from '@/components/content/ContentApp';
import { UI_HOST_TAG } from '@/lib/target';

/** Sub-frames smaller than this cannot show the popup usefully. */
const MIN_FRAME = { width: 320, height: 200 };

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  runAt: 'document_idle',
  cssInjectionMode: 'ui',

  async main(ctx) {
    const isSubFrame = window.self !== window.top;
    if (
      isSubFrame &&
      (window.innerWidth < MIN_FRAME.width || window.innerHeight < MIN_FRAME.height)
    ) {
      return;
    }

    // After the extension reloads or updates, Chrome invalidates this script's
    // context but keeps the old script alive on the page. Any pending extension
    // API call then rejects with "Extension context invalidated". Swallow exactly
    // that error — the UI is already being unmounted via ctx.onInvalidated, and a
    // page reload brings in a fresh script. Everything else still surfaces.
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const message =
        event.reason instanceof Error ? event.reason.message : String(event.reason);
      if (message.includes('Extension context invalidated')) event.preventDefault();
    };
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    ctx.onInvalidated(() =>
      window.removeEventListener('unhandledrejection', onUnhandledRejection),
    );

    const ui = await createShadowRootUi(ctx, {
      name: UI_HOST_TAG,
      position: 'inline',
      anchor: 'body',
      // Stops our typing from triggering the host page's keyboard shortcuts.
      isolateEvents: true,
      onMount: (container, _shadow, shadowHost) => {
        // Fallback only. WXT's `:host { all: initial !important }` reset outranks inline
        // styles, so the layout that actually applies is the `:host` rule in tailwind.css.
        shadowHost.style.cssText =
          'position:fixed;top:0;left:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147483647;';

        const app = document.createElement('div');
        container.append(app);
        const root = ReactDOM.createRoot(app);
        root.render(<ContentApp />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });

    ui.mount();
  },
});
