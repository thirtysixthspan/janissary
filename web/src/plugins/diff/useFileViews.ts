import { useCallback, useLayoutEffect, useState } from 'react';
import type { DiffFile, DiffPayload } from '@shared/plugins/diff/shared';
import { nextFileView, startsCollapsed } from './file-view';

type FileView = {
  collapsed?: boolean;
  request?: symbol;
  failure?: { reason: unknown };
};

export function useFileViews(
  { root, source, files }: DiffPayload,
  requestContext: (path: string, fullFile: boolean) => Promise<unknown>,
) {
  const [views, setViews] = useState(new Map<string, FileView>());
  const key = useCallback((file: DiffFile) => JSON.stringify([root, source, file.path]), [root, source]);

  useLayoutEffect(() => {
    const listed = new Set(files.map((file) => key(file)));
    setViews((current) => {
      const kept = [...current].filter(([id]) => listed.has(id));
      return kept.length === current.size ? current : new Map(kept);
    });
  }, [files, key]);

  const isCollapsed = (file: DiffFile) => views.get(key(file))?.collapsed ?? startsCollapsed(file);
  const failure = (file: DiffFile) => views.get(key(file))?.failure;

  const flip = (file: DiffFile) => {
    const id = key(file);
    const collapsed = !isCollapsed(file);
    setViews((current) => new Map(current).set(id, { ...current.get(id), collapsed }));
  };

  const cycle = async (file: DiffFile) => {
    const action = nextFileView(file, isCollapsed(file));
    if (action === 'wait') return;

    const id = key(file);
    if (action === 'open' || action === 'close') {
      setViews((current) => new Map(current).set(id, { collapsed: action === 'close' }));
      return;
    }

    const request = Symbol();
    setViews((current) => new Map(current).set(id, {
      collapsed: action === 'compact' ? true : current.get(id)?.collapsed,
      request,
    }));
    try {
      await requestContext(file.path, action === 'expand');
    } catch (error) {
      setViews((current) => {
        const view = current.get(id);
        if (view?.request !== request) return current;
        return new Map(current).set(id, { ...view, failure: { reason: error } });
      });
    }
  };

  return { key, isCollapsed, failure, flip, cycle };
}
