import type { ReactNode } from 'react';
import { PinIcon, TrashIcon } from './icons';
import { IconButton } from './ui';
import { relativeTime } from '@/lib/ui';
import type { HistoryEntry } from '@/lib/types';

export function HistoryItem({
  entry,
  actions,
  onPin,
  onDelete,
  selected,
}: {
  entry: HistoryEntry;
  actions?: ReactNode;
  onPin?: (pinned: boolean) => void;
  onDelete?: () => void;
  selected?: boolean;
}) {
  const body = entry.applied || entry.variants[0]?.text || entry.original;

  return (
    <li
      className={
        'group rounded-xl p-2.5 ring-1 transition ' +
        (selected
          ? 'bg-brand-50 ring-brand-300 dark:bg-brand-900/30 dark:ring-brand-700'
          : 'bg-white ring-slate-200 hover:ring-slate-300 dark:bg-slate-800/60 dark:ring-slate-700 dark:hover:ring-slate-600')
      }
    >
      <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="truncate font-medium">{entry.hostname ?? 'Unknown site'}</span>
        <span aria-hidden="true">·</span>
        <span className="shrink-0">{relativeTime(entry.createdAt)}</span>
        {entry.applied && (
          <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
            sent
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          {onPin && (
            <IconButton
              label={entry.pinned ? 'Unpin' : 'Pin'}
              className="size-6"
              onClick={() => onPin(!entry.pinned)}
            >
              <PinIcon filled={entry.pinned} className="size-3.5" />
            </IconButton>
          )}
          {onDelete && (
            <IconButton label="Delete" className="size-6" onClick={onDelete}>
              <TrashIcon className="size-3.5" />
            </IconButton>
          )}
        </span>
      </div>

      <p className="line-clamp-3 text-xs leading-relaxed whitespace-pre-line text-slate-700 dark:text-slate-200">
        {body}
      </p>

      {actions && <div className="mt-2 flex flex-wrap gap-1.5">{actions}</div>}
    </li>
  );
}
