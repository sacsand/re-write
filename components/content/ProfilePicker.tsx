import { useEffect, useState } from 'react';
import { sendToBackground, toErrorMessage } from '@/lib/messaging';
import type { ContextProfile } from '@/lib/types';
import { cn } from '@/lib/ui';
import { FOCUS_RING } from '@/components/ui';

export function ProfilePicker({
  selectedIds,
  onToggle,
}: {
  selectedIds: string[];
  onToggle: (profile: ContextProfile) => void;
}) {
  const [profiles, setProfiles] = useState<ContextProfile[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void sendToBackground({ type: 'context-profiles:list' })
      .then((list) => {
        if (active) setProfiles(list);
      })
      .catch((cause) => {
        if (active) setError(toErrorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, []);

  if (error || profiles.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-ink-muted">Context profiles</p>
      <div className="flex flex-wrap gap-1.5">
        {profiles.map((profile) => {
          const selected = selectedIds.includes(profile.id);
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => onToggle(profile)}
              title={profile.content.slice(0, 120)}
              className={cn(
                'rounded-lg px-2.5 py-1.5 text-xs font-medium tracking-tight transition ring-1',
                FOCUS_RING,
                selected
                  ? 'bg-accent text-on-accent ring-accent'
                  : 'bg-panel text-ink ring-line hover:ring-line-strong',
              )}
            >
              {profile.title || 'Untitled'}
            </button>
          );
        })}
      </div>
    </div>
  );
}
