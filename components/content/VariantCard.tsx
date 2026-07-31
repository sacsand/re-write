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
    <li className="ac-pop-in rounded-xl bg-white p-2.5 ring-1 ring-slate-200 transition hover:ring-slate-300 dark:bg-slate-800/60 dark:ring-slate-700 dark:hover:ring-slate-600">
      <div className="mb-1.5 flex items-center gap-2">
        <span className="bg-brand-100 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300 rounded-full px-2 py-0.5 text-[11px] font-medium">
          {variant.label}
        </span>
        <span className="ml-auto text-[11px] text-slate-400">
          {variant.text.length} chars
        </span>
        <IconButton label="Copy" className="size-6" onClick={onCopy}>
          {copied ? (
            <CheckIcon className="size-3.5 text-emerald-600" />
          ) : (
            <CopyIcon className="size-3.5" />
          )}
        </IconButton>
      </div>

      <p className="text-[13px] leading-relaxed whitespace-pre-line text-slate-800 dark:text-slate-100">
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
