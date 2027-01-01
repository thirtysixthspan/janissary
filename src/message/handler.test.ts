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

  it('routes client plugin failure reports and acknowledges them', () => {
    const controller = makeController();
    const replies = dispatchCall(controller, 18, {
      method: 'pluginFailed', params: { tab: 'video', reason: 'chunk rejected' },
    });
    expect(controller.pluginFailed).toHaveBeenCalledWith('video', 'chunk rejected');
    expect(replies).toEqual([{ t: 'rpc-reply', id: 18, result: 'ok' }]);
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

  it('routes editorSuggest to a deferred reply carrying the callback result', async () => {
    const controller = makeController();
    (controller.editorSuggest as ReturnType<typeof vi.fn>).mockImplementation((_params, callback) => {
      callback({ hunks: [] });
    });
    const replies = dispatchCall(controller, 46, {
      method: 'editorSuggest',
      params: { url: 'file:///a.ts', persona: 'reviewer', content: 'x', prompt: 'improve' },
    });
    expect(controller.editorSuggest).toHaveBeenCalledWith({ url: 'file:///a.ts', persona: 'reviewer', content: 'x', prompt: 'improve' }, expect.any(Function));
    await vi.waitFor(() => {
      expect(replies).toEqual([{ t: 'rpc-reply', id: 46, result: { hunks: [] } }]);
    });
  });

  it('does not reply to saveFile while its promise is pending and acknowledges once it resolves', async () => {
    const controller = makeController();
    const saving = Promise.withResolvers<void>();
    vi.mocked(controller.saveFile).mockReturnValueOnce(saving.promise);
    const replies = dispatchCall(controller, 52, {
      method: 'saveFile', params: { url: 'file:///a.ts', content: 'x' },
    });
    expect(controller.saveFile).toHaveBeenCalledWith('file:///a.ts', 'x', undefined);
    expect(replies).toEqual([]);
    saving.resolve();
    await vi.waitFor(() => {
      expect(replies).toEqual([{ t: 'rpc-reply', id: 52, result: 'ok' }]);
    });
  });

  it('returns saveFile promise rejections as RPC errors', async () => {
    const controller = makeController();
    vi.mocked(controller.saveFile).mockRejectedValueOnce(new Error('disk full'));
    const replies = dispatchCall(controller, 53, {
      method: 'saveFile', params: { url: 'file:///a.ts', content: 'x', expectedHash: '1-abc' },
    });
    await vi.waitFor(() => {
      expect(replies).toEqual([{ t: 'rpc-reply', id: 53, error: 'disk full' }]);
    });
  });
});
