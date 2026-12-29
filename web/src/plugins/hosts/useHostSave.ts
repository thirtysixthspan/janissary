import { useState } from 'react';
import type { SaveHostIntent } from '@shared/plugins/hosts/shared';
import { isSaveHostResult } from '@shared/plugins/hosts/shared';
import type { TabPluginClientCapabilities } from '../api';

export function useHostSave(
  intent: TabPluginClientCapabilities['intent'],
  onSaved: (name: string) => void,
) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = () => { setError(null); };

  const save = async (fields: Omit<SaveHostIntent, 'originalName'>, originalName?: string) => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const reply = await intent<unknown>('save', {
        ...fields,
        ...(originalName !== undefined && { originalName }),
      });
      if (!isSaveHostResult(reply)) {
        setError('Could not save host.');
        return;
      }
      if (!reply.ok) {
        setError(reply.error);
        return;
      }
      onSaved(reply.name);
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : 'Could not save host.');
    } finally {
      setPending(false);
    }
  };

  return { pending, error, clearError, save };
}
