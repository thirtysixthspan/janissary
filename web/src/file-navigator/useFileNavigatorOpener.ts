import { useState } from 'react';
import type React from 'react';
import type { FileOpenerChoice } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';

export type PendingOpeners = { path: string; paths: string[]; choices: FileOpenerChoice[]; selected: number };

export function useFileNavigatorOpener(client: JanusClient, label: string) {
  const [pending, setPending] = useState<PendingOpeners | null>(null);

  const open = (path: string, edit: boolean) => {
    if (typeof client.request !== 'function') {
      sendOpen(client, label, path, edit ? 'edit' : 'open');
      return;
    }
    void client.request({
      method: 'fileNavigatorOpeners', params: { label, relPath: path, edit },
    }).then((result) => {
      if (!result.ok) return;
      if (result.value.command) sendOpen(client, label, path, result.value.command);
      else if (result.value.choices.length > 0) {
        setPending({ path, paths: [path], choices: result.value.choices, selected: 0 });
      }
    });
  };

  // The row context menu's "Open with": always show the chooser, even for a file whose extension a
  // registered opener claims and would normally open straight away. A client with no request
  // support has no chooser to show, so it falls back to the plain open the way `open` does.
  const openWith = (path: string, paths = [path]) => {
    if (typeof client.request !== 'function') {
      sendOpen(client, label, path, 'open');
      return;
    }
    void client.request({
      method: 'fileNavigatorOpeners', params: { label, relPath: path, edit: false, all: true },
    }).then((result) => {
      if (result.ok && result.value.choices.length > 0) {
        setPending({ path, paths, choices: result.value.choices, selected: 0 });
      }
    });
  };

  const choose = (choiceIndex: number) => {
    if (!pending) return;
    const choice = pending.choices[choiceIndex];
    if (choice?.command === 'edit text') {
      for (const path of pending.paths) sendOpen(client, label, path, choice.command);
    } else if (choice) sendOpen(client, label, pending.path, choice.command);
    setPending(null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!pending) return false;
    switch (e.key) {
      case 'ArrowUp': { e.preventDefault(); setPending({ ...pending, selected: Math.max(0, pending.selected - 1) }); break; }
      case 'ArrowDown': { e.preventDefault(); setPending({ ...pending, selected: Math.min(pending.choices.length - 1, pending.selected + 1) }); break; }
      case 'Enter': { e.preventDefault(); choose(pending.selected); break; }
      case 'Escape': { e.preventDefault(); setPending(null); break; }
      default: { return true; }
    }
    return true;
  };

  return { pending, open, openWith, choose, onKeyDown };
}

// The navigator label identifies the root through lookup and the eventual open or edit.
function sendOpen(
  client: JanusClient, label: string, path: string,
  command: FileOpenerChoice['command'],
): void {
  client.send({ method: 'fileNavigatorOpen', params: { label, relPath: path, command } });
}
