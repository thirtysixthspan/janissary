import path from 'node:path';
import { messageBus } from '../bus.js';
import type { Managers } from '../managers.js';
import { clearEditorCommit, tabRuntime } from '../tab/runtime.js';
import { commitLeftStagingInPlace, commitRoot } from '../git/commit.js';
import { writeGitFailureOutput } from '../git/failure-output.js';
import { commitFailureLeavesStagedText, commitFailureText, commitSuccessText, NOTHING_TO_COMMIT_TEXT } from '../file-navigator/commit-report.js';
import { isRemoteCacheFile } from '../file-navigator/remote/file-cache.js';
import { notify } from '../notifications/index.js';

const REST_HOLD_MS = 3000;

// The editor metadata row's commit-to-origin icon, the navigator commit button applied to this
// one file: stage the file, commit, rebase onto `origin`, and push — the current branch's own
// name — all through the same `commitRoot` cycle the navigator runs. The message is the
// navigator's generated single-file default; the outcome is reported the same way, as one
// notifications line, with the icon cycling committing → committed/error → rest.
export function commitEditorFile(managers: Managers, url: string, message: string): void {
  const tab = managers.tab.editorTabByUrl(url);
  if (!tab || tab.runtime?.closing || tab.editor.commit === 'committing') return;
  const label = tab.label;
  const filePath = tab.editor.path;
  if (isRemoteCacheFile(filePath)) {
    notify(managers, 'file-operation', label, 'Could not commit: remote files commit from their navigator');
    return;
  }
  const runtime = tabRuntime(tab);
  clearEditorCommit(runtime);
  runtime.editorCommit = {};
  const commit = runtime.editorCommit;
  const settled = (state?: 'committed' | 'error') => {
    const current = managers.tab.editorTab(label);
    if (current?.runtime !== runtime || runtime.editorCommit !== commit) return;
    current.editor = { ...current.editor, commit: state };
    if (state === undefined) clearEditorCommit(runtime);
    else commit.resetTimer = setTimeout(() => settled(), REST_HOLD_MS);
    messageBus.emit('state', { type: 'dirty' });
  };
  tab.editor = { ...tab.editor, commit: 'committing' };
  messageBus.emit('state', { type: 'dirty' });
  void (async () => {
    try {
      const result = await commitRoot(path.dirname(filePath), message, [filePath]);
      if (!result.committed) {
        notify(managers, 'file-operation', label, NOTHING_TO_COMMIT_TEXT);
        settled();
        return;
      }
      notify(managers, 'file-operation', label, commitSuccessText(result.summary));
      settled('committed');
    } catch (error) {
      notify(
        managers, 'file-operation', label,
        commitLeftStagingInPlace(error) ? commitFailureLeavesStagedText(error) : commitFailureText(error),
        { openFile: writeGitFailureOutput(label, Date.now(), error) },
      );
      settled('error');
    }
  })();
}
