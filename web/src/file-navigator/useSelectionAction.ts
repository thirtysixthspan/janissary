import { useRef, useState } from 'react';
import type { FileSelectionAction } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';

// The server offers a plugin action for the clicked file or its selection. Keep the paths the
// offer was made for so activating it still targets those files if the selection has changed.
export function useSelectionAction(client: JanusClient, index: number) {
  const [offer, setOffer] = useState<{ entry: FileSelectionAction; paths: string[] } | null>(null);
  const generation = useRef(0);

  const clear = () => {
    generation.current += 1;
    setOffer(null);
  };

  const query = (paths: string[]) => {
    clear();
    if (paths.length === 0 || typeof client.request !== 'function') return;
    const queryGeneration = generation.current;
    void client.request<FileSelectionAction | null>({
      method: 'fileNavigatorSelectionAction', params: { index, paths },
    }).then((result) => {
      if (generation.current === queryGeneration && result.ok && result.value) {
        setOffer({ entry: result.value, paths });
      }
    });
  };

  const run = () => {
    if (!offer) return;
    client.send({
      method: 'runFileNavigatorSelectionAction', params: { index, paths: offer.paths, action: offer.entry.action },
    });
  };

  return { entry: offer?.entry ?? null, query, run, clear };
}
