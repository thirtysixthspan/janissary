import type { Managers } from '../managers.js';

export function renameEditorFile(managers: Managers, url: string, name: string): void {
  const tab = managers.tab.editorTabByUrl(url);
  const index = tab ? managers.tab.findIndex(tab.label) : -1;
  if (index !== -1) managers.tab.renameTab(index, name);
}
