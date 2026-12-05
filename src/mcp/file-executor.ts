import path from 'node:path';
import type { Managers } from '../managers.js';
import { openInEditor } from '../openers/editor.js';
import type { OpenContext } from '../openers/types.js';
import { EDIT_TOOL } from './file-tools.js';
import { harnessFileRoot, resolveFileTarget } from './file-target.js';
import type { ToolExecutor } from './tools.js';

export const FILE_UNAUTHORIZED = 'Unauthorized';
export const FILE_CANCELLED = 'File call cancelled.';

function fileContext(
  managers: Managers,
  refusal: { text?: string },
  authorization: { authorizedRoot: string; sourceId: string },
): OpenContext {
  return {
    note: (text) => { refusal.text = text; },
    openEditorTab: (view) => managers.tab.openEditorTab({ ...view, ...authorization }),
    registerFile: (absPath) => managers.tab.registerFile(absPath),
    openExternally: () => false,
    runPluginOpener: () => Promise.resolve(),
  };
}

export function createFileExecutor(managers: Managers): ToolExecutor {
  return async (toolName, args, signal, identity) => {
    if (identity === undefined) return { text: FILE_UNAUTHORIZED, isError: true };
    if (signal.aborted) return { text: FILE_CANCELLED, isError: true };
    const requested = typeof args.path === 'string' ? args.path : '';
    const tab = managers.tab.byLabel(identity.sourceId);
    const root = harnessFileRoot({ workspaceDir: tab?.workspaceDir }, managers.tab.launchDir);
    const target = resolveFileTarget(root, requested);
    if (!target.ok) return { text: target.reason, isError: true };
    const line = toolName === EDIT_TOOL && typeof args.line === 'number' ? args.line : undefined;
    const refusal: { text?: string } = {};
    const context = fileContext(managers, refusal, { authorizedRoot: root, sourceId: identity.sourceId });
    const label = openInEditor(target.path, context, line);
    if (label === undefined) return { text: refusal.text ?? 'Could not open the file.', isError: true };
    return { text: `Opened ${path.basename(target.path)} in Janissary.`, isError: false };
  };
}
