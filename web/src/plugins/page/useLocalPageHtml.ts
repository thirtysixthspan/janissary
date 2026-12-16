import { useEffect, useState } from 'react';

export type LocalPageHtml =
  | { status: 'loading' }
  | { status: 'loaded'; html: string }
  | { status: 'failed' };

type Snapshot = { source: string; generation: number; content: LocalPageHtml };

export function useLocalPageHtml(source: string | undefined, generation: number): LocalPageHtml {
  const [snapshot, setSnapshot] = useState<Snapshot | undefined>();

  useEffect(() => {
    if (source === undefined) return;
    const controller = new AbortController();
    void fetch(source, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.text();
      })
      .then((html) => {
        if (!controller.signal.aborted) setSnapshot({ source, generation, content: { status: 'loaded', html } });
      })
      .catch(() => {
        if (!controller.signal.aborted) setSnapshot({ source, generation, content: { status: 'failed' } });
      });
    return () => { controller.abort(); };
  }, [source, generation]);

  if (snapshot === undefined || snapshot.source !== source || snapshot.generation !== generation) {
    return { status: 'loading' };
  }
  return snapshot.content;
}
