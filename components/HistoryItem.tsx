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
          ? 'bg-inset ring-line-strong'
          : 'bg-panel shadow-sm ring-line hover:ring-line-strong')
      }
    >
      <div className="mb-1 flex items-center gap-2 text-xs text-ink-muted">
        <span className="truncate font-medium">{entry.hostname ?? 'Unknown site'}</span>
        <span aria-hidden="true">·</span>
        <span className="shrink-0">{relativeTime(entry.createdAt)}</span>
        {entry.applied && (
          <span className="shrink-0 rounded-full bg-positive-soft px-1.5 text-xs font-medium text-positive">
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

      <p className="line-clamp-3 text-sm leading-relaxed whitespace-pre-line text-ink">
        {body}
      </p>

      {actions && <div className="mt-2 flex flex-wrap gap-1.5">{actions}</div>}
    </li>
  );
}
