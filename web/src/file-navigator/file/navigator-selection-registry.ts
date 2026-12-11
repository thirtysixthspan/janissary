import type { FileNavigatorSelectionRecord } from '@shared/protocol';
import { createKeyedRegistry } from '../../shared/keyed-registry';

// Where every mounted file navigator publishes its current cursor/anchor/selection, keyed by tab
// label so tab-strip changes cannot associate one tree's state with another. The server owns the tree,
// but these three are client-only React state, so `files print` asks for them
// (see the `collect-tree-state` event). This module is the answer sheet: the
// hook writes into it on every selection change, and `ws.ts` reads it when the request arrives.

type PublishedSelection = { cursor: string | null; anchor: string | null; selected: Set<string> };

const selections = createKeyedRegistry<string, { selection: PublishedSelection }>();

export function publishNavigatorSelection(label: string, selection: PublishedSelection): () => void {
  return selections.register(label, { selection });
}

// Every registered navigator's selection, in the reply shape the RPC carries. `null` cursors and
// anchors are dropped rather than sent, matching the optional clauses `files print` writes.
export function collectNavigatorSelections(): FileNavigatorSelectionRecord[] {
  const records: FileNavigatorSelectionRecord[] = [];
  for (const [label, { selection }] of selections.entries()) {
    records.push({
      label,
      cursor: selection.cursor ?? undefined,
      anchor: selection.anchor ?? undefined,
      selected: [...selection.selected],
    });
  }
  return records;
}
