import { useEffect, useState } from 'react';
import { SparkleIcon } from '@/components/icons';
import { isVisibleInViewport } from '@/lib/anchor';
import { UI_HOST_TAG } from '@/lib/target';
import { cn, OPEN_SHORTCUT } from '@/lib/ui';

/** Gap kept between the button and the field's own edge. */
const INSET = 6;

export function Bubble({
  anchorEl,
  onOpen,
}: {
  anchorEl: HTMLElement;
  onOpen: () => void;
}) {
  const [floating, setFloating] = useState<HTMLElement | null>(null);
  const [visible, setVisible] = useState(() => isVisibleInViewport(anchorEl));
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  // Docks the button inside the field's own edge, Grammarly-style, instead of
  // floating outside it — that keeps it clear of dropdowns sites render below
  // the field (LinkedIn recent searches, mention/autocomplete popovers, etc.),
  // since those never overlap the field's own box.
  useEffect(() => {
    if (!floating) return;

    const reposition = () => {
      setVisible(isVisibleInViewport(anchorEl));

      const field = anchorEl.getBoundingClientRect();
      const button = floating.getBoundingClientRect();
      const fitsInsideBottom = field.height >= button.height + INSET * 2;

      const x = Math.max(field.left + INSET, field.right - button.width - INSET);
      const y = fitsInsideBottom
        ? field.bottom - button.height - INSET
        : field.top + (field.height - button.height) / 2;

      setPos({ x: Math.round(x), y: Math.round(y) });

      // Sites like LinkedIn toggle pre-rendered overlays (recent-searches
      // dropdowns) via class/style changes rather than inserting new DOM
      // nodes, so the body-level MutationObserver in content.tsx never
      // fires for them. Re-asserting ourselves as the last body child here
      // wins the equal-z-index DOM-order tiebreak against those overlays.
      const host = document.querySelector(UI_HOST_TAG);
      if (host && document.body.lastElementChild !== host) {
        document.body.append(host);
      }
    };

    reposition();
    const interval = setInterval(reposition, 400);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      clearInterval(interval);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [anchorEl, floating]);

  const ready = pos !== null;

  return (
    <button
      type="button"
      ref={setFloating}
      // Keeping focus in the page field means the caret position survives the click.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onOpen}
      title={`Write with AI (${OPEN_SHORTCUT})`}
      aria-label="Write with AI"
      className={cn(
        'ac-pop-in fixed z-[2147483647] flex h-6 items-center gap-1 rounded-full pr-2.5 pl-2 text-xs font-medium tracking-tight',
        'bg-accent text-on-accent shadow-md ring-1 ring-line-strong',
        'pointer-events-auto transition hover:opacity-90',
        // A white halo keeps the ink-on-ink focus stroke legible over dark pages.
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-accent',
        (!ready || !visible) && 'pointer-events-none opacity-0',
      )}
      style={{ left: pos?.x ?? 0, top: pos?.y ?? 0 }}
    >
      <SparkleIcon className="size-3.5" />
      Use AI
    </button>
  );
}
