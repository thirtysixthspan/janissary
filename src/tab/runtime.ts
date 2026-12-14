import { createHash, randomUUID } from 'node:crypto';
import type { Tab, TabRuntime } from './types.js';

export function tabRuntime(tab: Tab): TabRuntime {
  tab.runtime ??= { busy: false, context: [], queue: [] };
  return tab.runtime;
}

export function clearEditorCommit(runtime: TabRuntime | undefined): void {
  if (runtime?.editorCommit === undefined) return;
  clearTimeout(runtime.editorCommit.resetTimer);
  runtime.editorCommit = undefined;
}

export function tabIncarnation(tab: Tab): string {
  const runtime = tabRuntime(tab);
  runtime.incarnation ??= randomUUID();
  return runtime.incarnation;
}

export function incarnationIdentity(incarnation: string): string {
  return createHash('sha256').update(incarnation).digest('hex');
}

export function tabIdentityOf(tab: Tab): string {
  return incarnationIdentity(tabIncarnation(tab));
}

export function runtimeFor(tabs: Tab[], label: string): TabRuntime | undefined {
  const tab = tabs.find((candidate) => candidate.label === label);
  return tab ? tabRuntime(tab) : undefined;
}
