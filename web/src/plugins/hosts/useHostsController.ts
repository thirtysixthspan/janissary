import { useCallback, useState } from 'react';
import type { HostRow } from '@shared/plugins/hosts/shared';
import { fireIntent, type TabPluginClientCapabilities } from '../api';

async function settleDelete(
  intent: TabPluginClientCapabilities['intent'],
  name: string,
): Promise<void> {
  try {
    await intent('delete', { name });
  } catch {
    return;
  }
}

export function useHostsController(intent: TabPluginClientCapabilities['intent']) {
  const [pendingDelete, setPendingDelete] = useState<HostRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refresh = useCallback(() => {
    fireIntent({ intent }, 'refresh', {});
  }, [intent]);
  const importHosts = () => { fireIntent({ intent }, 'import', {}); };
  const exportHosts = () => { fireIntent({ intent }, 'export', {}); };
  const open = (row: HostRow) => { fireIntent({ intent }, 'open', { name: row.name }); };

  const requestDelete = (row: HostRow) => { setPendingDelete(row); };

  const confirmDelete = async () => {
    if (pendingDelete === null || deleting) return;
    setDeleting(true);
    await settleDelete(intent, pendingDelete.name);
    setDeleting(false);
    setPendingDelete(null);
  };

  const cancelDelete = () => { if (!deleting) setPendingDelete(null); };

  return {
    refresh,
    importHosts,
    exportHosts,
    open,
    pendingDelete,
    deleting,
    requestDelete,
    confirmDelete,
    cancelDelete,
  };
}
