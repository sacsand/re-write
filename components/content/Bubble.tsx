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
        'ac-pop-in fixed flex items-center gap-1 rounded-full py-1 pr-2.5 pl-2 text-xs font-medium',
        'bg-brand-600 text-white shadow-lg shadow-black/20 ring-1 ring-black/5',
        'pointer-events-auto transition hover:bg-brand-700 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none',
        (!ready || !visible) && 'pointer-events-none opacity-0',
      )}
      style={{ left: x, top: y }}
    >
      <SparkleIcon className="size-3.5" />
      AI
    </button>
  );
}
