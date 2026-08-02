import { useCallback, useEffect, useState } from 'react';
import { getSettings, onSettingsChanged, saveSettings } from './settings';
import type { Settings } from './types';

/** Loads settings and keeps them in sync across every extension surface. */
export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    let active = true;
    void getSettings()
      .then((value) => {
        if (active) setSettings(value);
      })
      .catch(() => {
        // The extension context can be invalidated mid-load (reload/update);
        // the UI is about to be unmounted anyway, so there is nothing to show.
      });
    const unsubscribe = onSettingsChanged((value) => {
      if (active) setSettings(value);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const update = useCallback(async (patch: Partial<Settings>) => {
    // Optimistic so inputs stay responsive; storage events reconcile afterwards.
    setSettings((prev) => (prev ? { ...prev, ...patch } : prev));
    await saveSettings(patch);
  }, []);

  return { settings, update };
}
