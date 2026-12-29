import { describe, it, expect, vi } from 'vitest';
import { handle } from './handler.js';
import type { Controller } from '../controller.js';
import type { ClientMessage, ServerEvent, RpcCall } from '../protocol.js';

const makeController = () =>
  ({
    view: vi.fn(() => []),
    stateEvent: vi.fn(() => ({ t: 'state' })),
    managers: {
      tab: {
        activeTab: 0,
        launchDir: '/proj',
        findIndex: vi.fn(() => 2),
        setActiveTab: vi.fn(),
        moveTabToOtherPane: vi.fn(),
      },
      questions: { answer: vi.fn(() => true) },
      schedule: { clearAll: vi.fn() },
    },
    dispatch: vi.fn(),
    answerQuestion: vi.fn(),
    updateQuestionDraft: vi.fn(),
    launchShellFor: vi.fn(),
    openDiffFor: vi.fn(),
    setActiveTab: vi.fn(),
    focusTab: vi.fn(),
    moveTabToOtherPane: vi.fn(),
    closeTab: vi.fn(),
    renameTab: vi.fn(),
    editQueuedCommand: vi.fn(),
    deleteQueuedCommand: vi.fn(),
    moveTab: vi.fn(),
    reorderTab: vi.fn(),
    reorderTabTo: vi.fn(),
    reorderTabToSibling: vi.fn(),
    complete: vi.fn(() => ({ suggestions: [] })),
    resize: vi.fn(),
    ptyInput: vi.fn(),
    ptyResize: vi.fn(),
    ptyKill: vi.fn(),
    runSuggestion: vi.fn(),
    rateSuggestion: vi.fn(),
    saveFile: vi.fn(),
    remoteSession: vi.fn(),
    pluginIntent: vi.fn(async () => ({ echoed: true })),
    pluginFailed: vi.fn(),
    fileNavigatorToggle: vi.fn(),
    fileNavigatorCollapseAll: vi.fn(),
    fileNavigatorPull: vi.fn(),
    fileNavigatorCommit: vi.fn(),
    fileNavigatorNothingToCommit: vi.fn(),
    fileNavigatorReroot: vi.fn(),
    moveFileNavigatorItem: vi.fn(),
    deleteFileNavigatorItem: vi.fn(),
    setDock: vi.fn(),
    resetMonitorContext: vi.fn(),
    monitorContextSnapshot: vi.fn(),
    syncEditorBuffer: vi.fn(),
    resyncEditorTab: vi.fn(),
    renameEditorFile: vi.fn(),
    commitEditorFile: vi.fn(),
    undoFileNavigatorItem: vi.fn(() => ({})),
    redoFileNavigatorItem: vi.fn(() => ({})),
    openFileNavigatorFor: vi.fn(),
    revealInFileNavigator: vi.fn(),
    fileNavigatorRevealApplied: vi.fn(),
    moveFileNavigatorItems: vi.fn(() => ({ total: 0, failedPaths: [] })),
    pasteFileNavigatorItems: vi.fn(() => ({ total: 0, failedPaths: [] })),
    deleteFileNavigatorItems: vi.fn(() => ({ total: 0, failedPaths: [] })),
    renameFileNavigatorItem: vi.fn(),
    fileNavigatorSearch: vi.fn(async () => []),
    revealFileNavigatorItem: vi.fn(),
    fileNavigatorOpeners: vi.fn(() => ({ choices: [] })),
    reportFileNavigatorSelection: vi.fn(),
    openTranscriptFileFor: vi.fn(),
    openAcpTranscript: vi.fn(),
    openConnectionRecord: vi.fn(),
    reportLayout: vi.fn(),
    reportBlockedCommand: vi.fn(),
    projectFiles: vi.fn(async () => ({ root: '/proj', paths: [] })),
    projectFilesFallback: vi.fn(() => ({ root: '/proj', paths: [] })),
    editorPersonas: vi.fn(() => []),
    editorSuggest: vi.fn(),
    editorPluginFailed: vi.fn(),
  }) as unknown as Controller;

const dispatchCall = (controller: Controller, id: number, call: RpcCall) => {
  const replies: ServerEvent[] = [];
  handle(controller, { t: 'rpc', id, ...call } as ClientMessage, (event) => {
    replies.push(event);
  });
  return replies;
};

describe('handle', () => {
  it('does not acknowledge an unknown method', () => {
    const controller = makeController();
    const replies: ServerEvent[] = [];
    handle(
      controller,
      { t: 'rpc', id: 99, method: 'unknown', params: {} } as unknown as ClientMessage,
      (event) => { replies.push(event); },
    );
    expect(replies).toEqual([]);
  });

  it('routes setActiveTab and acknowledges', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 1, { method: 'setActiveTab', params: { index: 2 } });
    expect(controller.setActiveTab).toHaveBeenCalledWith(2);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 1, result: 'ok' }]);
  });

  it('returns synchronous result failures as RPC errors', () => {
    const controller = makeController();
    vi.mocked(controller.complete).mockImplementationOnce(() => {
      throw new Error('completion failed');
    });

    const replies = dispatchCall(controller, 50, {
      method: 'complete', params: { text: 'op', cursor: 2 },
    });

    expect(replies).toEqual([{ t: 'rpc-reply', id: 50, error: 'completion failed' }]);
  });

  // One method carries both verbs, so the dispatcher has one arm and the verb rides the params —
  // there is no second decoder and no second controller method saying the same thing.
  it.each(['detach', 'attach'] as const)('routes remoteSession %s to the controller', (action) => {
    const controller = makeController();
    vi.mocked(controller.remoteSession).mockReturnValue(true);
    const replies = dispatchCall(controller, 71, {
      method: 'remoteSession', params: { action, label: 'claude' },
    });
    expect(controller.remoteSession).toHaveBeenCalledWith(action, 'claude');
    expect(replies).toEqual([{ t: 'rpc-reply', id: 71, result: true }]);
  });

  // The control on the other end spins until this answers, so a refusal has to be distinguishable
  // from a success on the wire. An `ack` replied `'ok'` to both, which is what left it spinning.
  it('answers remoteSession with the refusal rather than a blanket ok', () => {
    const controller = makeController();
    vi.mocked(controller.remoteSession).mockReturnValue(false);
    const replies = dispatchCall(controller, 72, {
      method: 'remoteSession', params: { action: 'detach', label: 'claude' },
    });
    expect(replies).toEqual([{ t: 'rpc-reply', id: 72, result: false }]);
  });

  it('focuses a tab through the controller façade', () => {
    const controller = makeController();
    dispatchCall(controller, 32, { method: 'focusTab', params: { label: 'build' } });
    expect(controller.focusTab).toHaveBeenCalledWith('build');
  });

  it('routes closeTab to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 2, { method: 'closeTab', params: { label: 'build' } });
    expect(controller.closeTab).toHaveBeenCalledWith('build', undefined);
  });

  it('routes renameTab to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 3, { method: 'renameTab', params: { index: 1, title: 'bob' } });
    expect(controller.renameTab).toHaveBeenCalledWith(1, 'bob');
  });

  it('routes editQueuedCommand to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 19, { method: 'editQueuedCommand', params: { index: 0, text: 'echo hi' } });
    expect(controller.editQueuedCommand).toHaveBeenCalledWith(0, 'echo hi', undefined);
  });

  it('routes deleteQueuedCommand to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 20, { method: 'deleteQueuedCommand', params: { index: 0 } });
    expect(controller.deleteQueuedCommand).toHaveBeenCalledWith(0, undefined);
  });

  it('routes the tab a queue edit or delete names', () => {
    const controller = makeController();
    dispatchCall(controller, 21, { method: 'editQueuedCommand', params: { index: 1, text: 'ls', tab: 'shell1' } });
    dispatchCall(controller, 22, { method: 'deleteQueuedCommand', params: { index: 2, tab: 'shell1' } });
    expect(controller.editQueuedCommand).toHaveBeenCalledWith(1, 'ls', 'shell1');
    expect(controller.deleteQueuedCommand).toHaveBeenCalledWith(2, 'shell1');
  });

  it('routes moveTab to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 4, { method: 'moveTab', params: { dir: 1 } });
    expect(controller.moveTab).toHaveBeenCalledWith(1);
  });

  it('routes moveTabToOtherPane through the controller façade', () => {
    const controller = makeController();
    dispatchCall(controller, 34, { method: 'moveTabToOtherPane', params: { index: 2 } });
    expect(controller.moveTabToOtherPane).toHaveBeenCalledWith(2);
  });

  it('routes reorderTab to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 5, { method: 'reorderTab', params: { dir: -1 } });
    expect(controller.reorderTab).toHaveBeenCalledWith(-1);
  });

  it('routes reorderTabTo to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 33, { method: 'reorderTabTo', params: { from: 1, to: 3 } });
    expect(controller.reorderTabTo).toHaveBeenCalledWith(1, 3);
  });

  it('routes the sibling form of reorderTabTo and acknowledges', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 35, {
      method: 'reorderTabTo',
      params: { parentIdentity: 'parent', sourceIdentity: 'source', destinationIdentity: 'destination' },
    });
    expect(controller.reorderTabToSibling).toHaveBeenCalledExactlyOnceWith('parent', 'source', 'destination');
    expect(replies).toEqual([{ t: 'rpc-reply', id: 35, result: 'ok' }]);
  });

  it('routes resize to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 8, { method: 'resize', params: { cols: 80, rows: 24 } });
    expect(controller.resize).toHaveBeenCalledWith(80, 24);
  });

  it('routes ptyInput to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 9, { method: 'ptyInput', params: { id: 'p1', data: 'ls\n' } });
    expect(controller.ptyInput).toHaveBeenCalledWith('p1', 'ls\n', undefined);
  });

  it('routes ptyResize to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 10, { method: 'ptyResize', params: { id: 'p1', cols: 100, rows: 40 } });
    expect(controller.ptyResize).toHaveBeenCalledWith('p1', 100, 40, undefined);
  });

  it('routes ptyKill to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 11, { method: 'ptyKill', params: { id: 'p1' } });
    expect(controller.ptyKill).toHaveBeenCalledWith('p1');
  });

  it('routes runSuggestion to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 12, { method: 'runSuggestion', params: { id: 's1' } });
    expect(controller.runSuggestion).toHaveBeenCalledWith('s1');
  });

  it('routes rateSuggestion to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 13, { method: 'rateSuggestion', params: { id: 's1', up: true } });
    expect(controller.rateSuggestion).toHaveBeenCalledWith('s1', true);
  });

  it('routes a plugin intent and replies with the plugin result', async () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 15, {
      method: 'pluginIntent', params: { tab: 'video', intent: 'echo', payload: { value: 1 } },
    });
    expect(controller.pluginIntent).toHaveBeenCalledWith('video', 'echo', { value: 1 });
    await vi.waitFor(() => {
      expect(replies).toEqual([{ t: 'rpc-reply', id: 15, result: { echoed: true } }]);
    });
  });

  it('returns plugin intent rejections as RPC errors', async () => {
    const controller = makeController();
    vi.mocked(controller.pluginIntent).mockRejectedValueOnce(new Error('plugin disabled'));
    const replies = dispatchCall(controller, 16, {
      method: 'pluginIntent', params: { tab: 'video', intent: 'echo', payload: null },
    });
    await vi.waitFor(() => {
      expect(replies).toEqual([{ t: 'rpc-reply', id: 16, error: 'plugin disabled' }]);
    });
  });

  it('rejects malformed plugin intent fields without calling the controller', () => {
    const controller = makeController();
    const replies: ServerEvent[] = [];
    handle(controller, {
      t: 'rpc', id: 17, method: 'pluginIntent',
      params: { tab: 2, intent: 'echo', payload: {} },
    } as unknown as ClientMessage, (event) => { replies.push(event); });
    expect(controller.pluginIntent).not.toHaveBeenCalled();
    expect(replies).toEqual([{ t: 'rpc-reply', id: 17, error: 'Invalid pluginIntent params' }]);
  });

  it('routes client plugin failure reports and acknowledges them', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 18, {
      method: 'pluginFailed', params: { tab: 'video', reason: 'chunk rejected' },
    });
    expect(controller.pluginFailed).toHaveBeenCalledWith('video', 'chunk rejected');
    expect(replies).toEqual([{ t: 'rpc-reply', id: 18, result: 'ok' }]);
  });

  it('returns closed plugin failure reports as RPC errors', () => {
    const controller = makeController();
    vi.mocked(controller.pluginFailed).mockImplementationOnce(() => {
      throw new Error('Plugin tab "closed" not found');
    });
    const replies = dispatchCall(controller, 20, {
      method: 'pluginFailed', params: { tab: 'closed', reason: 'late failure' },
    });
    expect(replies).toEqual([{
      t: 'rpc-reply', id: 20, error: 'Plugin tab "closed" not found',
    }]);
  });

  it('rejects malformed client plugin failure reports', () => {
    const controller = makeController();
    const replies: ServerEvent[] = [];
    handle(controller, {
      t: 'rpc', id: 19, method: 'pluginFailed', params: { tab: 'video', reason: [] },
    } as unknown as ClientMessage, (event) => { replies.push(event); });
    expect(controller.pluginFailed).not.toHaveBeenCalled();
    expect(replies).toEqual([{ t: 'rpc-reply', id: 19, error: 'Invalid pluginFailed params' }]);
  });

  it('routes saveFile to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 14, { method: 'saveFile', params: { url: 'file:///a.ts', content: 'x' } });
    expect(controller.saveFile).toHaveBeenCalledWith('file:///a.ts', 'x', undefined);
  });

  it('routes saveFile with the hash of the content the buffer last matched', () => {
    const controller = makeController();
    dispatchCall(controller, 14, { method: 'saveFile', params: { url: 'file:///a.ts', content: 'x', expectedHash: '1-abc' } });
    expect(controller.saveFile).toHaveBeenCalledWith('file:///a.ts', 'x', '1-abc');
  });

  it('routes renameEditorFile to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 15, { method: 'renameEditorFile', params: { url: '/open/1', name: 'plan.md' } });
    expect(controller.renameEditorFile).toHaveBeenCalledWith('/open/1', 'plan.md');
  });

  it('routes commitEditorFile to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 16, { method: 'commitEditorFile', params: { url: '/open/1', message: 'sync: notes.txt' } });
    expect(controller.commitEditorFile).toHaveBeenCalledWith('/open/1', 'sync: notes.txt');
  });

  it('routes fileNavigatorToggle to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 15, { method: 'fileNavigatorToggle', params: { label: 'files', path: '/a' } });
    expect(controller.fileNavigatorToggle).toHaveBeenCalledWith('files', '/a');
  });

  it('routes fileNavigatorCollapseAll to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 16, { method: 'fileNavigatorCollapseAll', params: { label: 'files' } });
    expect(controller.fileNavigatorCollapseAll).toHaveBeenCalledWith('files');
  });

  it('routes fileNavigatorPull to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 16, { method: 'fileNavigatorPull', params: { label: 'files' } });
    expect(controller.fileNavigatorPull).toHaveBeenCalledWith('files');
  });

  it('routes fileNavigatorCommit with the message and paths it carried', () => {
    const controller = makeController();
    dispatchCall(controller, 16, {
      method: 'fileNavigatorCommit', params: { label: 'files', message: 'commit: a.md', paths: ['a.md'] },
    });
    expect(controller.fileNavigatorCommit).toHaveBeenCalledWith('files', 'commit: a.md', ['a.md']);
  });

  it('routes fileNavigatorNothingToCommit to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 16, { method: 'fileNavigatorNothingToCommit', params: { label: 'files' } });
    expect(controller.fileNavigatorNothingToCommit).toHaveBeenCalledWith('files');
  });

  it('routes fileNavigatorReroot to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 17, { method: 'fileNavigatorReroot', params: { label: 'files' } });
    expect(controller.fileNavigatorReroot).toHaveBeenCalledWith('files', undefined);
  });

  it('routes moveFileNavigatorItem to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 19, { method: 'moveFileNavigatorItem', params: { label: 'files', fromRelPath: 'a', toRelPath: 'b' } });
    expect(controller.moveFileNavigatorItem).toHaveBeenCalledWith('files', 'a', 'b', undefined);
  });

  it('routes moveFileNavigatorItem with its overwrite flag and replies with its result', () => {
    const controller = makeController();
    (controller.moveFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({ conflictPaths: ['a'] });
    const replies = dispatchCall(controller, 45, {
      method: 'moveFileNavigatorItem', params: { label: 'files', fromRelPath: 'a', toRelPath: 'b', overwrite: true },
    });
    expect(controller.moveFileNavigatorItem).toHaveBeenCalledWith('files', 'a', 'b', true);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 45, result: { conflictPaths: ['a'] } }]);
  });

  it('routes deleteFileNavigatorItem to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 20, { method: 'deleteFileNavigatorItem', params: { label: 'files', relPath: 'a' } });
    expect(controller.deleteFileNavigatorItem).toHaveBeenCalledWith('files', 'a');
  });

  it('routes moveFileNavigatorItems and replies with its result', () => {
    const controller = makeController();
    (controller.moveFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 2, failedPaths: ['b'] });
    const replies = dispatchCall(controller, 44, {
      method: 'moveFileNavigatorItems',
      params: { label: 'files', sourcePaths: ['a', 'b'], destinationPath: 'dest' },
    });
    expect(controller.moveFileNavigatorItems).toHaveBeenCalledWith('files', ['a', 'b'], 'dest', undefined);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 44, result: { total: 2, failedPaths: ['b'] } }]);
  });

  it('routes deleteFileNavigatorItems and replies with its result', () => {
    const controller = makeController();
    (controller.deleteFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 2, failedPaths: [] });
    const replies = dispatchCall(controller, 45, {
      method: 'deleteFileNavigatorItems',
      params: { label: 'files', paths: ['a', 'b'] },
    });
    expect(controller.deleteFileNavigatorItems).toHaveBeenCalledWith('files', ['a', 'b']);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 45, result: { total: 2, failedPaths: [] } }]);
  });

  it('routes pasteFileNavigatorItems and replies with its result', () => {
    const controller = makeController();
    (controller.pasteFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 1, failedPaths: [] });
    const replies = dispatchCall(controller, 46, {
      method: 'pasteFileNavigatorItems',
      params: { label: 'files', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'copy' },
    });
    expect(controller.pasteFileNavigatorItems).toHaveBeenCalledWith('files', ['/a/b.txt'], 'dest', 'copy', undefined);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 46, result: { total: 1, failedPaths: [] } }]);
  });

  it('routes reportFileNavigatorSelection to the tree-state resolver', () => {
    const controller = makeController();
    dispatchCall(controller, 47, {
      method: 'reportFileNavigatorSelection',
      params: { id: 7, navigators: [] },
    });
    expect(controller.reportFileNavigatorSelection).toHaveBeenCalledWith(7, []);
  });

  it('routes setDock to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 18, { method: 'setDock', params: { index: 0, dock: 'left' } });
    expect(controller.setDock).toHaveBeenCalledWith(0, 'left');
  });

  it('routes resetMonitorContext to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 22, { method: 'resetMonitorContext', params: { name: 'agent-1' } });
    expect(controller.resetMonitorContext).toHaveBeenCalledWith('agent-1');
  });

  it('routes monitorContextSnapshot to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 23, { method: 'monitorContextSnapshot', params: { name: 'agent-1' } });
    expect(controller.monitorContextSnapshot).toHaveBeenCalledWith('agent-1');
  });

  it('routes editorSync to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 24, { method: 'editorSync', params: { url: 'file:///a.ts', content: 'x' } });
    expect(controller.syncEditorBuffer).toHaveBeenCalledWith('file:///a.ts', 'x');
  });

  it('routes resyncEditorTab to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 26, { method: 'resyncEditorTab', params: { url: 'file:///a.ts' } });
    expect(controller.resyncEditorTab).toHaveBeenCalledWith('file:///a.ts');
  });

  it('routes undoFileNavigatorItem and replies with its result', () => {
    const controller = makeController();
    (controller.undoFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({ conflict: { fromRelPath: 'a', toRelPath: 'b' } });
    const replies = dispatchCall(controller, 25, { method: 'undoFileNavigatorItem', params: { label: 'files', overwrite: true } });
    expect(controller.undoFileNavigatorItem).toHaveBeenCalledWith('files', true, undefined);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 25, result: { conflict: { fromRelPath: 'a', toRelPath: 'b' } } }]);
  });

  it('routes redoFileNavigatorItem and replies with its result', () => {
    const controller = makeController();
    (controller.redoFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({});
    const replies = dispatchCall(controller, 26, { method: 'redoFileNavigatorItem', params: { label: 'files' } });
    expect(controller.redoFileNavigatorItem).toHaveBeenCalledWith('files', undefined, undefined);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 26, result: {} }]);
  });

  it('routes openFileNavigatorFor to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 27, { method: 'openFileNavigatorFor', params: { label: 'janus' } });
    expect(controller.openFileNavigatorFor).toHaveBeenCalledWith('janus');
  });

  it('routes revealInFileNavigator and acknowledges it', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 28, {
      method: 'revealInFileNavigator', params: { label: 'editor', requestOrder: 9 },
    });
    expect(controller.revealInFileNavigator).toHaveBeenCalledWith('editor', 9);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 28, result: 'ok' }]);
  });

  it('routes fileNavigatorRevealApplied and acknowledges it', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 32, {
      method: 'fileNavigatorRevealApplied', params: { label: 'files', revision: 4 },
    });
    expect(controller.fileNavigatorRevealApplied).toHaveBeenCalledWith('files', 4);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 32, result: 'ok' }]);
  });

  it('routes answerQuestion through the controller façade', () => {
    const controller = makeController();
    dispatchCall(controller, 31, {
      method: 'answerQuestion',
      params: { tab: 'janus', id: 'question-1', answer: 'Yes' },
    });
    expect(controller.answerQuestion).toHaveBeenCalledWith('janus', 'question-1', 'Yes');
  });

  it('routes updateQuestionDraft through the controller façade', () => {
    const controller = makeController();
    const answers = { release: 'stable', sections: ['Intro'] };
    const replies = dispatchCall(controller, 35, {
      method: 'updateQuestionDraft',
      params: { tab: 'janus', id: 'question-1', step: 1, answers },
    });
    expect(controller.updateQuestionDraft).toHaveBeenCalledWith('janus', 'question-1', 1, answers);
    expect(replies).toEqual([{ t: 'rpc-reply', id: 35, result: 'ok' }]);
  });

  it('acknowledges an ignored draft with no error reply', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 36, {
      method: 'updateQuestionDraft',
      params: { tab: 'janus', id: 'stale-id', step: 3, answers: {} },
    });
    expect(controller.updateQuestionDraft).toHaveBeenCalledWith('janus', 'stale-id', 3, {});
    expect(replies).toEqual([{ t: 'rpc-reply', id: 36, result: 'ok' }]);
    expect(replies.some((reply) => 'error' in reply)).toBe(false);
  });

  it('routes openTranscriptFileFor through the controller façade', () => {
    const controller = makeController();
    dispatchCall(controller, 30, { method: 'openTranscriptFileFor', params: { label: 'claude' } });
    expect(controller.openTranscriptFileFor).toHaveBeenCalledWith('claude');
  });

  it('routes openAcpTranscript through the controller façade', () => {
    const controller = makeController();
    dispatchCall(controller, 29, { method: 'openAcpTranscript', params: { acpRef: { scope: 'tab', label: 'janus', role: 'ask' } } });
    expect(controller.openAcpTranscript).toHaveBeenCalledWith({ scope: 'tab', label: 'janus', role: 'ask' });
  });

  it('routes openConnectionRecord through the controller façade', () => {
    const controller = makeController();
    dispatchCall(controller, 29, { method: 'openConnectionRecord', params: { tab: 'janus', recordId: 'record-1' } });
    expect(controller.openConnectionRecord).toHaveBeenCalledWith({ tab: 'janus', recordId: 'record-1' });
    expect(controller.openAcpTranscript).not.toHaveBeenCalled();
  });

  it('routes reportLayout through the controller façade', () => {
    const controller = makeController();
    dispatchCall(controller, 30, {
      method: 'reportLayout',
      params: { sidebarLeft: 320, sidebarRight: 280, tabAreaPct: 70, splitPct: 62.5 },
    });
    expect(controller.reportLayout).toHaveBeenCalledWith({
      sidebarLeft: 320, sidebarRight: 280, tabAreaPct: 70, splitPct: 62.5,
    });
  });

  it('routes a blocked-command report through the controller façade and acknowledges it', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 31, {
      method: 'reportBlockedCommand', params: { text: 'hist', tab: 'shell1' },
    });
    expect(controller.reportBlockedCommand).toHaveBeenCalledWith('hist', 'shell1');
    expect(replies).toEqual([{ t: 'rpc-reply', id: 31, result: 'ok' }]);
  });

  it('routes projectFiles to a deferred reply carrying the resolved root and paths', async () => {
    const controller = makeController();
    (controller.projectFiles as ReturnType<typeof vi.fn>).mockResolvedValue({ root: '/proj', paths: ['a.ts', 'b.ts'] });
    const replies: ServerEvent[] = [];
    handle(controller, { t: 'rpc', id: 29, method: 'projectFiles', params: {} } as ClientMessage, (event) => { replies.push(event); });
    expect(replies).toEqual([]);
    await vi.waitFor(() => expect(replies).toHaveLength(1));
    expect(replies).toEqual([{ t: 'rpc-reply', id: 29, result: { root: '/proj', paths: ['a.ts', 'b.ts'] } }]);
  });

  it('replies with an empty paths list — never leaving the request pending — when the listing rejects', async () => {
    const controller = makeController();
    (controller.projectFiles as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('boom'));
    const replies: ServerEvent[] = [];
    handle(controller, { t: 'rpc', id: 30, method: 'projectFiles', params: {} } as ClientMessage, (event) => { replies.push(event); });
    await vi.waitFor(() => expect(replies).toHaveLength(1));
    expect(replies).toEqual([{ t: 'rpc-reply', id: 30, result: { root: '/proj', paths: [] } }]);
  });

  it('routes fileNavigatorSearch to a deferred reply carrying the resolved paths', async () => {
    const controller = makeController();
    (controller.fileNavigatorSearch as ReturnType<typeof vi.fn>).mockResolvedValue(['a.ts', 'b.ts']);
    const replies: ServerEvent[] = [];
    handle(controller, { t: 'rpc', id: 31, method: 'fileNavigatorSearch', params: { label: 'files' } } as ClientMessage, (event) => { replies.push(event); });
    expect(replies).toEqual([]);
    await vi.waitFor(() => expect(replies).toHaveLength(1));
    expect(controller.fileNavigatorSearch).toHaveBeenCalledWith('files');
    expect(replies).toEqual([{ t: 'rpc-reply', id: 31, result: { paths: ['a.ts', 'b.ts'] } }]);
  });

  it('replies with an empty paths list for fileNavigatorSearch — never leaving the request pending — when the listing rejects', async () => {
    const controller = makeController();
    (controller.fileNavigatorSearch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('boom'));
    const replies: ServerEvent[] = [];
    handle(controller, { t: 'rpc', id: 32, method: 'fileNavigatorSearch', params: { label: 'files' } } as ClientMessage, (event) => { replies.push(event); });
    await vi.waitFor(() => expect(replies).toHaveLength(1));
    expect(replies).toEqual([{ t: 'rpc-reply', id: 32, result: { paths: [] } }]);
  });

  it('routes revealFileNavigatorItem through the controller façade', () => {
    const controller = makeController();
    dispatchCall(controller, 33, { method: 'revealFileNavigatorItem', params: { label: 'files', relPath: 'src/a.ts' } });
    expect(controller.revealFileNavigatorItem).toHaveBeenCalledWith('files', 'src/a.ts');
  });

  it('routes launchShellFor to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 48, { method: 'launchShellFor', params: { label: 'janus' } });
    expect(controller.launchShellFor).toHaveBeenCalledWith('janus');
  });

  it('routes openDiffFor to the controller', () => {
    const controller = makeController();
    dispatchCall(controller, 49, { method: 'openDiffFor', params: { label: 'janus' } });
    expect(controller.openDiffFor).toHaveBeenCalledWith('janus');
  });

  it('routes editorPersonas to a reply carrying the editor persona names', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 43, { method: 'editorPersonas', params: {} });
    expect(controller.editorPersonas).toHaveBeenCalledOnce();
    expect(replies).toEqual([{ t: 'rpc-reply', id: 43, result: { names: expect.any(Array) } }]);
  });

  it('routes editorSuggest to a deferred reply carrying the callback result', () => {
    const controller = makeController();
    (controller.editorSuggest as ReturnType<typeof vi.fn>).mockImplementation((_params, callback) => {
      callback({ hunks: [] });
    });
    const replies = dispatchCall(controller, 46, {
      method: 'editorSuggest',
      params: { url: 'file:///a.ts', persona: 'reviewer', content: 'x', prompt: 'improve' },
    });
    expect(controller.editorSuggest).toHaveBeenCalledWith({ url: 'file:///a.ts', persona: 'reviewer', content: 'x', prompt: 'improve' }, expect.any(Function));
    expect(replies).toEqual([{ t: 'rpc-reply', id: 46, result: { hunks: [] } }]);
  });

  it('routes an editor plugin failure report through the controller façade', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 48, {
      method: 'editorPluginFailed',
      params: { url: 'file:///a.ts', plugin: 'commenting', reason: 'exports no handler' },
    });
    expect(controller.editorPluginFailed)
      .toHaveBeenCalledWith('file:///a.ts', 'commenting', 'exports no handler');
    expect(replies).toEqual([{ t: 'rpc-reply', id: 48, result: 'ok' }]);
  });

  it('rejects malformed editor plugin failure reports without calling the controller', () => {
    const controller = makeController();
    const replies: ServerEvent[] = [];
    handle(controller, {
      t: 'rpc', id: 49, method: 'editorPluginFailed',
      params: { url: 'file:///a.ts', plugin: 7, reason: 'nope' },
    } as unknown as ClientMessage, (event) => { replies.push(event); });
    expect(controller.editorPluginFailed).not.toHaveBeenCalled();
    expect(replies).toEqual([{
      t: 'rpc-reply', id: 49, error: 'Invalid editorPluginFailed params',
    }]);
  });
});
