import type { Tab, EditorView } from './types.js';
import type { TabGroup } from './groups.js';
import { addEditorTab } from './creators.js';
import { releaseFileReference } from './file-registry.js';
import { messageBus } from '../bus.js';

type EditorTabTarget = {
  tabs: Tab[];
  activeTab: number;
  setActiveTab(index: number): void;
  applyOpenResult(result: { tabs: Tab[]; activeTab: number }): void;
  openFiles: Map<string, string>;
  // MCP file tools set this to the calling harness's group; command-bar opens leave it unset and
  // keep inheriting the active tab's placement.
  groupOverride?: TabGroup;
};

// The editor already showing a literal path, if any. A reopen asks this before transferring a body
// so a cache write cannot discard an unsaved draft or replace a retired write-back route.
export function findOpenEditor(
  tabs: readonly Tab[], file: string,
): (Tab & { editor: EditorView }) | undefined {
  return tabs.find(
    (tab): tab is Tab & { editor: EditorView } => tab.editor?.path === file,
  );
}

export function openEditorTab(
  target: EditorTabTarget, view: EditorView, watch: (label: string, path: string) => void,
  onCreated?: (label: string) => void,
): string {
  const existing = view.newFile ? undefined : findOpenEditor(target.tabs, view.path);
  if (existing) {
    releaseFileReference(target.openFiles, view.url);
    if (view.line !== undefined) {
      existing.editor.line = view.line;
      existing.editor.lineRequest = (existing.editor.lineRequest ?? 0) + 1;
    }
    target.setActiveTab(target.tabs.indexOf(existing));
    messageBus.emit('state', { type: 'dirty' });
    return existing.label;
  }
  const result = addEditorTab(target.tabs, target.activeTab, view, target.groupOverride);
  target.applyOpenResult(result);
  const label = result.tabs[result.activeTab].label;
  onCreated?.(label);
  watch(label, view.path);
  messageBus.emit('state', { type: 'dirty' });
  return label;
}
