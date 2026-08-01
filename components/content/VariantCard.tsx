import { CheckIcon, CopyIcon } from '@/components/icons';
import { Button, IconButton } from '@/components/ui';
import type { Variant } from '@/lib/types';

export function VariantCard({
  variant,
  copied,
  onCopy,
  onReplace,
  onInsertAtCaret,
}: {
  variant: Variant;
  copied: boolean;
  onCopy: () => void;
  onReplace: () => void;
  onInsertAtCaret: () => void;
}) {
  return (
    <li className="ac-pop-in rounded-xl bg-panel p-2.5 shadow-sm ring-1 ring-line transition hover:ring-line-strong">
      <div className="mb-1.5 flex items-center gap-2">
        <span className="rounded-full bg-inset px-2 py-0.5 text-xs font-medium tracking-tight text-ink ring-1 ring-line">
          {variant.label}
        </span>
        <span className="ml-auto text-xs text-ink-faint">{variant.text.length} chars</span>
        <IconButton label="Copy" className="size-6" onClick={onCopy}>
          {copied ? (
            <CheckIcon className="size-3.5 text-positive" />
          ) : (
            <CopyIcon className="size-3.5" />
          )}
        </IconButton>
      </div>

      <p className="text-base leading-relaxed whitespace-pre-line text-ink">
        {variant.text}
      </p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button size="sm" variant="primary" onClick={onReplace}>
          Use this
        </Button>
        <Button size="sm" onClick={onInsertAtCaret}>
          Insert at cursor
        </Button>
      </div>
    </li>
  );
}
