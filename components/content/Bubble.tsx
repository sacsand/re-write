import { useEffect, useState } from 'react';
import { SparkleIcon } from '@/components/icons';
import { isVisibleInViewport, useAnchor } from '@/lib/anchor';
import { cn, OPEN_SHORTCUT } from '@/lib/ui';

export function Bubble({
  anchorEl,
  onOpen,
}: {
  anchorEl: HTMLElement;
  onOpen: () => void;
}) {
  const [floating, setFloating] = useState<HTMLElement | null>(null);
  const [visible, setVisible] = useState(() => isVisibleInViewport(anchorEl));
  const { x, y, ready } = useAnchor(anchorEl, floating, {
    placement: 'bottom-end',
    gap: 5,
  });

  // The field can scroll out of view or collapse while still holding focus.
  useEffect(() => {
    const check = () => setVisible(isVisibleInViewport(anchorEl));
    check();
    const interval = setInterval(check, 400);
    window.addEventListener('scroll', check, true);
    window.addEventListener('resize', check);
    return () => {
      clearInterval(interval);
      window.removeEventListener('scroll', check, true);
      window.removeEventListener('resize', check);
    };
  }, [anchorEl]);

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
        'ac-pop-in fixed flex h-6 items-center gap-1 rounded-full pr-2.5 pl-2 text-xs font-medium tracking-tight',
        'bg-accent text-on-accent shadow-md ring-1 ring-line-strong',
        'pointer-events-auto transition hover:opacity-90',
        // A white halo keeps the ink-on-ink focus stroke legible over dark pages.
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-accent',
        (!ready || !visible) && 'pointer-events-none opacity-0',
      )}
      style={{ left: x, top: y }}
    >
      <SparkleIcon className="size-3.5" />
      AI
    </button>
  );
}
