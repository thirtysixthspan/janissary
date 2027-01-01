import { describe, it, expect, vi } from 'vitest';
import { handle } from './handler.js';
import { FILE_NAVIGATOR_HANDLERS } from './file-navigator.js';
import { MONITOR_HANDLERS } from './monitor.js';
import { SCHEDULE_HANDLERS } from './schedule.js';
import { SESSION_HANDLERS } from './sessions.js';
import type { Controller } from '../controller.js';
import type { ClientMessage, ServerEvent, RpcCall } from '../protocol.js';
import type { SocketSender } from './rpc-handlers.js';

const send: SocketSender = vi.fn();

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
    closeScheduleLaunch: vi.fn(),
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
    const result = SESSION_HANDLERS.remoteSession(controller, { action, label: 'claude' }, send);
    expect(controller.remoteSession).toHaveBeenCalledWith(action, 'claude');
    expect(result).toBe(true);
  });

  // The control on the other end spins until this answers, so a refusal has to be distinguishable
  // from a success on the wire. An `ack` replied `'ok'` to both, which is what left it spinning.
  it('answers remoteSession with the refusal rather than a blanket ok', () => {
    const controller = makeController();
    vi.mocked(controller.remoteSession).mockReturnValue(false);
    const result = SESSION_HANDLERS.remoteSession(
      controller, { action: 'detach', label: 'claude' }, send,
    );
    expect(result).toBe(false);
  });

  it('routes runSuggestion to the controller', () => {
    const controller = makeController();
    const result = MONITOR_HANDLERS.runSuggestion(controller, { id: 's1' }, send);
    expect(controller.runSuggestion).toHaveBeenCalledWith('s1');
    expect(result).toBeUndefined();
  });

  it('routes rateSuggestion to the controller', () => {
    const controller = makeController();
    const result = MONITOR_HANDLERS.rateSuggestion(controller, { id: 's1', up: true }, send);
    expect(controller.rateSuggestion).toHaveBeenCalledWith('s1', true);
    expect(result).toBeUndefined();
  });

  it('routes closeScheduleLaunch to the controller with no arguments', () => {
    const controller = makeController();
    const result = SCHEDULE_HANDLERS.closeScheduleLaunch(controller, {}, send);
    expect(controller.closeScheduleLaunch).toHaveBeenCalledWith();
    expect(result).toBeUndefined();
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
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorToggle(
      controller, { label: 'files', path: '/a' }, send,
    );
    expect(controller.fileNavigatorToggle).toHaveBeenCalledWith('files', '/a');
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorCollapseAll to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorCollapseAll(controller, { label: 'files' }, send);
    expect(controller.fileNavigatorCollapseAll).toHaveBeenCalledWith('files');
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorPull to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorPull(controller, { label: 'files' }, send);
    expect(controller.fileNavigatorPull).toHaveBeenCalledWith('files');
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorCommit with the message and paths it carried', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorCommit(controller, {
      label: 'files', message: 'commit: a.md', paths: ['a.md'],
    }, send);
    expect(controller.fileNavigatorCommit).toHaveBeenCalledWith('files', 'commit: a.md', ['a.md']);
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorNothingToCommit to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorNothingToCommit(
      controller, { label: 'files' }, send,
    );
    expect(controller.fileNavigatorNothingToCommit).toHaveBeenCalledWith('files');
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorReroot to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorReroot(controller, { label: 'files' }, send);
    expect(controller.fileNavigatorReroot).toHaveBeenCalledWith('files', undefined);
    expect(result).toBeUndefined();
  });

  it('routes moveFileNavigatorItem to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.moveFileNavigatorItem(controller, {
      label: 'files', fromRelPath: 'a', toRelPath: 'b',
    }, send);
    expect(controller.moveFileNavigatorItem).toHaveBeenCalledWith('files', 'a', 'b', undefined);
    expect(result).toBeUndefined();
  });

  it('routes moveFileNavigatorItem with its overwrite flag and returns its result', () => {
    const controller = makeController();
    (controller.moveFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({ conflictPaths: ['a'] });
    const result = FILE_NAVIGATOR_HANDLERS.moveFileNavigatorItem(controller, {
      label: 'files', fromRelPath: 'a', toRelPath: 'b', overwrite: true,
    }, send);
    expect(controller.moveFileNavigatorItem).toHaveBeenCalledWith('files', 'a', 'b', true);
    expect(result).toEqual({ conflictPaths: ['a'] });
  });

  it('routes deleteFileNavigatorItem to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.deleteFileNavigatorItem(
      controller, { label: 'files', relPath: 'a' }, send,
    );
    expect(controller.deleteFileNavigatorItem).toHaveBeenCalledWith('files', 'a');
    expect(result).toBeUndefined();
  });

  it('does not reply to deleteFileNavigatorItem while its promise is pending and acknowledges once it settles', async () => {
    const controller = makeController();
    const deleting = Promise.withResolvers<void>();
    vi.mocked(controller.deleteFileNavigatorItem).mockReturnValueOnce(deleting.promise);
    const replies = dispatchCall(controller, 54, {
      method: 'deleteFileNavigatorItem', params: { label: 'files', relPath: 'a' },
    });
    expect(controller.deleteFileNavigatorItem).toHaveBeenCalledWith('files', 'a');
    expect(replies).toEqual([]);
    deleting.resolve();
    await vi.waitFor(() => {
      expect(replies).toEqual([{ t: 'rpc-reply', id: 54, result: 'ok' }]);
    });
  });

  it('returns deleteFileNavigatorItem promise rejections as RPC errors', async () => {
    const controller = makeController();
    vi.mocked(controller.deleteFileNavigatorItem).mockRejectedValueOnce(new Error('delete failed'));
    const replies = dispatchCall(controller, 55, {
      method: 'deleteFileNavigatorItem', params: { label: 'files', relPath: 'a' },
    });
    await vi.waitFor(() => {
      expect(replies).toEqual([{ t: 'rpc-reply', id: 55, error: 'delete failed' }]);
    });
  });

  it('routes moveFileNavigatorItems and returns its result', () => {
    const controller = makeController();
    (controller.moveFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 2, failedPaths: ['b'] });
    const result = FILE_NAVIGATOR_HANDLERS.moveFileNavigatorItems(controller, {
      label: 'files', sourcePaths: ['a', 'b'], destinationPath: 'dest',
    }, send);
    expect(controller.moveFileNavigatorItems).toHaveBeenCalledWith('files', ['a', 'b'], 'dest', undefined);
    expect(result).toEqual({ total: 2, failedPaths: ['b'] });
  });

  it('routes deleteFileNavigatorItems and returns its result', () => {
    const controller = makeController();
    (controller.deleteFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 2, failedPaths: [] });
    const result = FILE_NAVIGATOR_HANDLERS.deleteFileNavigatorItems(
      controller, { label: 'files', paths: ['a', 'b'] }, send,
    );
    expect(controller.deleteFileNavigatorItems).toHaveBeenCalledWith('files', ['a', 'b']);
    expect(result).toEqual({ total: 2, failedPaths: [] });
  });

  it('routes pasteFileNavigatorItems and returns its result', () => {
    const controller = makeController();
    (controller.pasteFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 1, failedPaths: [] });
    const result = FILE_NAVIGATOR_HANDLERS.pasteFileNavigatorItems(controller, {
      label: 'files', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'copy',
    }, send);
    expect(controller.pasteFileNavigatorItems).toHaveBeenCalledWith('files', ['/a/b.txt'], 'dest', 'copy', undefined);
    expect(result).toEqual({ total: 1, failedPaths: [] });
  });

  it('routes reportFileNavigatorSelection to the tree-state resolver', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.reportFileNavigatorSelection(
      controller, { id: 7, navigators: [] }, send,
    );
    expect(controller.reportFileNavigatorSelection).toHaveBeenCalledWith(7, []);
    expect(result).toBeUndefined();
  });

  it('routes resetMonitorContext to the controller', () => {
    const controller = makeController();
    const result = MONITOR_HANDLERS.resetMonitorContext(controller, { name: 'agent-1' }, send);
    expect(controller.resetMonitorContext).toHaveBeenCalledWith('agent-1');
    expect(result).toBeUndefined();
  });

  it('routes monitorContextSnapshot to the controller', () => {
    const controller = makeController();
    const result = MONITOR_HANDLERS.monitorContextSnapshot(controller, { name: 'agent-1' }, send);
    expect(controller.monitorContextSnapshot).toHaveBeenCalledWith('agent-1');
    expect(result).toBeUndefined();
  });

  it('routes undoFileNavigatorItem and returns its result', () => {
    const controller = makeController();
    (controller.undoFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({ conflict: { fromRelPath: 'a', toRelPath: 'b' } });
    const result = FILE_NAVIGATOR_HANDLERS.undoFileNavigatorItem(
      controller, { label: 'files', overwrite: true }, send,
    );
    expect(controller.undoFileNavigatorItem).toHaveBeenCalledWith('files', true, undefined);
    expect(result).toEqual({ conflict: { fromRelPath: 'a', toRelPath: 'b' } });
  });

  it('routes redoFileNavigatorItem and returns its result', () => {
    const controller = makeController();
    (controller.redoFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({});
    const result = FILE_NAVIGATOR_HANDLERS.redoFileNavigatorItem(controller, { label: 'files' }, send);
    expect(controller.redoFileNavigatorItem).toHaveBeenCalledWith('files', undefined, undefined);
    expect(result).toEqual({});
  });

  it('routes openFileNavigatorFor to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.openFileNavigatorFor(controller, { label: 'janus' }, send);
    expect(controller.openFileNavigatorFor).toHaveBeenCalledWith('janus');
    expect(result).toBeUndefined();
  });

  it('routes revealInFileNavigator to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.revealInFileNavigator(
      controller, { label: 'editor', requestOrder: 9 }, send,
    );
    expect(controller.revealInFileNavigator).toHaveBeenCalledWith('editor', 9);
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorRevealApplied to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorRevealApplied(
      controller, { label: 'files', revision: 4 }, send,
    );
    expect(controller.fileNavigatorRevealApplied).toHaveBeenCalledWith('files', 4);
    expect(result).toBeUndefined();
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

  it('routes fileNavigatorSearch to the resolved paths', async () => {
    const controller = makeController();
    (controller.fileNavigatorSearch as ReturnType<typeof vi.fn>).mockResolvedValue(['a.ts', 'b.ts']);
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorSearch(controller, { label: 'files' }, send);
    expect(controller.fileNavigatorSearch).toHaveBeenCalledWith('files');
    await expect(result).resolves.toEqual({ paths: ['a.ts', 'b.ts'] });
  });

  it('replies with an empty paths list for fileNavigatorSearch — never leaving the request pending — when the listing rejects', async () => {
    const controller = makeController();
    (controller.fileNavigatorSearch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('boom'));
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorSearch(controller, { label: 'files' }, send);
    await expect(result).resolves.toEqual({ paths: [] });
  });

  it('routes revealFileNavigatorItem through the controller façade', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.revealFileNavigatorItem(
      controller, { label: 'files', relPath: 'src/a.ts' }, send,
    );
    expect(controller.revealFileNavigatorItem).toHaveBeenCalledWith('files', 'src/a.ts');
    expect(result).toBeUndefined();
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
