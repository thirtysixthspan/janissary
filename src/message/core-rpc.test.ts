import { describe, expect, it, vi } from 'vitest';
import { coreHandlers } from './core-rpc.js';
import type { Controller } from '../controller.js';
import type { SocketSender } from './rpc-handlers.js';

const makeController = () =>
  ({
    stateEvent: vi.fn(() => ({ t: 'state' })),
    managers: {
      command: {
        dispatchTo: vi.fn(),
        executeCommand: vi.fn(),
      },
      tab: {
        findIndex: vi.fn((label: string) => (label === 'shell1' ? 2 : -1)),
      },
    },
    dispatch: vi.fn(),
    setActiveTab: vi.fn(),
    focusTab: vi.fn(),
    closeTab: vi.fn(),
    renameTab: vi.fn(),
    editQueuedCommand: vi.fn(),
    deleteQueuedCommand: vi.fn(),
    moveTab: vi.fn(),
    moveTabToOtherPane: vi.fn(),
    reorderTab: vi.fn(),
    reorderTabTo: vi.fn(),
    reorderTabToSibling: vi.fn(),
    revealNotifications: vi.fn(),
    closeHarnessLaunch: vi.fn(),
    answerQuestion: vi.fn(),
    updateQuestionDraft: vi.fn(),
    complete: vi.fn(() => ({ suggestions: [] })),
    resize: vi.fn(),
    ptyInput: vi.fn(),
    ptyResize: vi.fn(),
    ptyResync: vi.fn(),
    pluginTerminalAttach: vi.fn(() => true),
    ptyKill: vi.fn(),
    reportLayout: vi.fn(),
    reportBlockedCommand: vi.fn(),
    reportTerminalColors: vi.fn(),
    setDock: vi.fn(),
    launchShellFor: vi.fn(),
    openDiffFor: vi.fn(),
    openTranscriptFileFor: vi.fn(),
    openRecordingFor: vi.fn(),
    openMemoryFor: vi.fn(),
    openAcpTranscript: vi.fn(),
    openConnectionRecord: vi.fn(),
    projectFiles: vi.fn(async () => ({ root: '/proj', paths: [] })),
    projectFilesFallback: vi.fn(() => ({ root: '/proj', paths: [] })),
  }) as unknown as Controller;

const send: SocketSender = vi.fn();

describe('coreHandlers', () => {
  it('init sends the state event through the sender and returns undefined', () => {
    const controller = makeController();
    const sender: SocketSender = vi.fn();
    const result = coreHandlers.init(controller, {}, sender);
    expect(controller.stateEvent).toHaveBeenCalledOnce();
    expect(sender).toHaveBeenCalledWith({ t: 'state' });
    expect(result).toBeUndefined();
  });

  it('command dispatches plain when no tab is named', () => {
    const controller = makeController();
    const result = coreHandlers.command(controller, { text: 'ls' }, send);
    expect(controller.dispatch).toHaveBeenCalledWith('ls');
    expect(controller.managers.command.dispatchTo).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it('command dispatches to the named tab', () => {
    const controller = makeController();
    coreHandlers.command(controller, { text: 'ls', tab: 'shell1' }, send);
    expect(controller.managers.command.dispatchTo).toHaveBeenCalledWith('shell1', 'ls');
    expect(controller.dispatch).not.toHaveBeenCalled();
  });

  it('routes setActiveTab to the controller', () => {
    const controller = makeController();
    const result = coreHandlers.setActiveTab(controller, { index: 2 }, send);
    expect(controller.setActiveTab).toHaveBeenCalledWith(2);
    expect(result).toBeUndefined();
  });

  it('focuses a tab through the controller façade', () => {
    const controller = makeController();
    coreHandlers.focusTab(controller, { label: 'build' }, send);
    expect(controller.focusTab).toHaveBeenCalledWith('build');
  });

  it('routes closeTab to the controller', () => {
    const controller = makeController();
    coreHandlers.closeTab(controller, { label: 'build' }, send);
    expect(controller.closeTab).toHaveBeenCalledWith('build', undefined);
  });

  it('routes renameTab to the controller', () => {
    const controller = makeController();
    coreHandlers.renameTab(controller, { index: 1, title: 'bob' }, send);
    expect(controller.renameTab).toHaveBeenCalledWith(1, 'bob');
  });

  it('routes editQueuedCommand to the controller', () => {
    const controller = makeController();
    coreHandlers.editQueuedCommand(controller, { index: 0, text: 'echo hi' }, send);
    expect(controller.editQueuedCommand).toHaveBeenCalledWith(0, 'echo hi', undefined);
  });

  it('routes deleteQueuedCommand to the controller', () => {
    const controller = makeController();
    coreHandlers.deleteQueuedCommand(controller, { index: 0 }, send);
    expect(controller.deleteQueuedCommand).toHaveBeenCalledWith(0, undefined);
  });

  it('routes the tab a queue edit or delete names', () => {
    const controller = makeController();
    coreHandlers.editQueuedCommand(controller, { index: 1, text: 'ls', tab: 'shell1' }, send);
    coreHandlers.deleteQueuedCommand(controller, { index: 2, tab: 'shell1' }, send);
    expect(controller.editQueuedCommand).toHaveBeenCalledWith(1, 'ls', 'shell1');
    expect(controller.deleteQueuedCommand).toHaveBeenCalledWith(2, 'shell1');
  });

  it('routes moveTab to the controller', () => {
    const controller = makeController();
    coreHandlers.moveTab(controller, { dir: 1 }, send);
    expect(controller.moveTab).toHaveBeenCalledWith(1);
  });

  it('routes moveTabToOtherPane through the controller façade', () => {
    const controller = makeController();
    coreHandlers.moveTabToOtherPane(controller, { index: 2 }, send);
    expect(controller.moveTabToOtherPane).toHaveBeenCalledWith(2);
  });

  it('routes reorderTab to the controller', () => {
    const controller = makeController();
    coreHandlers.reorderTab(controller, { dir: -1 }, send);
    expect(controller.reorderTab).toHaveBeenCalledWith(-1);
  });

  it('routes reorderTabTo to the controller', () => {
    const controller = makeController();
    coreHandlers.reorderTabTo(controller, { from: 1, to: 3 }, send);
    expect(controller.reorderTabTo).toHaveBeenCalledWith(1, 3);
  });

  it('routes the sibling form of reorderTabTo', () => {
    const controller = makeController();
    const result = coreHandlers.reorderTabTo(
      controller,
      { parentIdentity: 'parent', sourceIdentity: 'source', destinationIdentity: 'destination' },
      send,
    );
    expect(controller.reorderTabToSibling).toHaveBeenCalledExactlyOnceWith('parent', 'source', 'destination');
    expect(result).toBeUndefined();
  });

  it('resetAcp returns the executeCommand promise with the ask-reset arguments', async () => {
    const controller = makeController();
    const resetting = Promise.resolve('reset done');
    (controller.managers.command.executeCommand as ReturnType<typeof vi.fn>).mockReturnValueOnce(resetting);
    const result = coreHandlers.resetAcp(controller, { tab: 'shell1' }, send);
    expect(controller.managers.tab.findIndex).toHaveBeenCalledExactlyOnceWith('shell1');
    expect(controller.managers.command.executeCommand)
      .toHaveBeenCalledWith('ask-reset', 'ask reset', 'shell1', 2);
    expect(result).toBe(resetting);
    await expect(result).resolves.toBe('reset done');
  });

  it('resetAcp propagates the executeCommand rejection', async () => {
    const controller = makeController();
    (controller.managers.command.executeCommand as ReturnType<typeof vi.fn>)
      .mockRejectedValueOnce(new Error('ask unavailable'));
    const result = coreHandlers.resetAcp(controller, { tab: 'shell1' }, send);
    expect(controller.managers.tab.findIndex).toHaveBeenCalledExactlyOnceWith('shell1');
    await expect(result).rejects.toThrow('ask unavailable');
  });

  it('routes revealNotifications to the controller', () => {
    const controller = makeController();
    coreHandlers.revealNotifications(controller, {}, send);
    expect(controller.revealNotifications).toHaveBeenCalledOnce();
  });

  it('routes closeHarnessLaunch to the controller', () => {
    const controller = makeController();
    coreHandlers.closeHarnessLaunch(controller, {}, send);
    expect(controller.closeHarnessLaunch).toHaveBeenCalledOnce();
  });

  it('routes answerQuestion through the controller façade', () => {
    const controller = makeController();
    coreHandlers.answerQuestion(
      controller, { tab: 'janus', id: 'question-1', answer: 'Yes' }, send,
    );
    expect(controller.answerQuestion).toHaveBeenCalledWith('janus', 'question-1', 'Yes');
  });

  it('routes updateQuestionDraft through the controller façade', () => {
    const controller = makeController();
    const answers = { release: 'stable', sections: ['Intro'] };
    coreHandlers.updateQuestionDraft(
      controller, { tab: 'janus', id: 'question-1', step: 1, answers }, send,
    );
    expect(controller.updateQuestionDraft).toHaveBeenCalledWith('janus', 'question-1', 1, answers);
  });

  it('returns the value complete produced', () => {
    const controller = makeController();
    const completed = { suggestions: ['open'] };
    (controller.complete as ReturnType<typeof vi.fn>).mockReturnValueOnce(completed);
    const result = coreHandlers.complete(controller, { text: 'op', cursor: 2 }, send);
    expect(controller.complete).toHaveBeenCalledWith('op', 2);
    expect(result).toBe(completed);
  });

  it('routes resize to the controller', () => {
    const controller = makeController();
    coreHandlers.resize(controller, { cols: 80, rows: 24 }, send);
    expect(controller.resize).toHaveBeenCalledWith(80, 24);
  });

  it('routes ptyInput to the controller', () => {
    const controller = makeController();
    coreHandlers.ptyInput(controller, { id: 'p1', data: 'ls\n' }, send);
    expect(controller.ptyInput).toHaveBeenCalledWith('p1', 'ls\n', undefined);
  });

  it('routes ptyResize to the controller', () => {
    const controller = makeController();
    coreHandlers.ptyResize(controller, { id: 'p1', cols: 100, rows: 40 }, send);
    expect(controller.ptyResize).toHaveBeenCalledWith('p1', 100, 40, undefined);
  });

  it('ptyResync passes the id and the identical sender to the controller', () => {
    const controller = makeController();
    const sender: SocketSender = vi.fn();
    coreHandlers.ptyResync(controller, { id: 'p1' }, sender);
    expect(controller.ptyResync).toHaveBeenCalledWith('p1', sender);
    expect(vi.mocked(controller.ptyResync).mock.calls[0][1]).toBe(sender);
  });

  it('returns the pluginTerminalAttach result', () => {
    const controller = makeController();
    (controller.pluginTerminalAttach as ReturnType<typeof vi.fn>).mockReturnValueOnce(true);
    const result = coreHandlers.pluginTerminalAttach(controller, { id: 'p1', tab: 'video' }, send);
    expect(controller.pluginTerminalAttach).toHaveBeenCalledWith('p1', 'video');
    expect(result).toBe(true);
  });

  it('routes ptyKill to the controller', () => {
    const controller = makeController();
    coreHandlers.ptyKill(controller, { id: 'p1' }, send);
    expect(controller.ptyKill).toHaveBeenCalledWith('p1');
  });

  it('routes reportLayout receiving the whole params object', () => {
    const controller = makeController();
    const params = { sidebarLeft: 320, sidebarRight: 280, tabAreaPct: 70, splitPct: 62.5 };
    coreHandlers.reportLayout(controller, params, send);
    expect(controller.reportLayout).toHaveBeenCalledWith(params);
    expect(vi.mocked(controller.reportLayout).mock.calls[0][0]).toBe(params);
  });

  it('routes a blocked-command report through the controller façade', () => {
    const controller = makeController();
    coreHandlers.reportBlockedCommand(controller, { text: 'hist', tab: 'shell1' }, send);
    expect(controller.reportBlockedCommand).toHaveBeenCalledWith('hist', 'shell1');
  });

  it('forwards valid terminal colors to the controller', () => {
    const controller = makeController();
    const palette = Array.from({ length: 16 }, () => '#102030');
    const result = coreHandlers.reportTerminalColors(
      controller, { id: 'p1', fg: '#ffffff', bg: '#000000', palette }, send,
    );
    expect(controller.reportTerminalColors).toHaveBeenCalledWith('p1', { fg: '#ffffff', bg: '#000000', palette });
    expect(result).toBeUndefined();
  });

  it('returns undefined without calling the controller for a suspect background', () => {
    const controller = makeController();
    const result = coreHandlers.reportTerminalColors(
      controller, { id: 'p1', fg: '#ffffff', bg: 'not-a-color' }, send,
    );
    expect(controller.reportTerminalColors).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it('routes setDock to the controller', () => {
    const controller = makeController();
    coreHandlers.setDock(controller, { index: 0, dock: 'left' }, send);
    expect(controller.setDock).toHaveBeenCalledWith(0, 'left');
  });

  it('routes launchShellFor to the controller', () => {
    const controller = makeController();
    coreHandlers.launchShellFor(controller, { label: 'janus' }, send);
    expect(controller.launchShellFor).toHaveBeenCalledWith('janus');
  });

  it('routes openDiffFor to the controller', () => {
    const controller = makeController();
    coreHandlers.openDiffFor(controller, { label: 'janus' }, send);
    expect(controller.openDiffFor).toHaveBeenCalledWith('janus');
  });

  it('routes openTranscriptFileFor through the controller façade', () => {
    const controller = makeController();
    coreHandlers.openTranscriptFileFor(controller, { label: 'claude' }, send);
    expect(controller.openTranscriptFileFor).toHaveBeenCalledWith('claude');
  });

  it('routes openRecordingFor to the controller', () => {
    const controller = makeController();
    coreHandlers.openRecordingFor(controller, { label: 'claude' }, send);
    expect(controller.openRecordingFor).toHaveBeenCalledWith('claude');
  });

  it('routes openMemoryFor to the controller', () => {
    const controller = makeController();
    coreHandlers.openMemoryFor(controller, { label: 'claude' }, send);
    expect(controller.openMemoryFor).toHaveBeenCalledWith('claude');
  });

  it('routes openAcpTranscript through the controller façade', () => {
    const controller = makeController();
    const acpRef = { scope: 'tab', label: 'janus', role: 'ask' } as const;
    coreHandlers.openAcpTranscript(controller, { acpRef }, send);
    expect(controller.openAcpTranscript).toHaveBeenCalledWith({ scope: 'tab', label: 'janus', role: 'ask' });
  });

  it('openConnectionRecord receives the whole params object', () => {
    const controller = makeController();
    const params = { tab: 'janus', recordId: 'record-1' };
    coreHandlers.openConnectionRecord(controller, params, send);
    expect(controller.openConnectionRecord).toHaveBeenCalledWith(params);
    expect(vi.mocked(controller.openConnectionRecord).mock.calls[0][0]).toBe(params);
  });

  it('projectFiles resolves the controller listing', async () => {
    const controller = makeController();
    (controller.projectFiles as ReturnType<typeof vi.fn>)
      .mockResolvedValue({ root: '/proj', paths: ['a.ts', 'b.ts'] });
    const result = coreHandlers.projectFiles(controller, {}, send);
    await expect(result).resolves.toEqual({ root: '/proj', paths: ['a.ts', 'b.ts'] });
  });

  it('projectFiles resolves the fallback when the listing rejects', async () => {
    const controller = makeController();
    (controller.projectFiles as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('boom'));
    (controller.projectFilesFallback as ReturnType<typeof vi.fn>)
      .mockReturnValue({ root: '/fallback', paths: [] });
    const result = coreHandlers.projectFiles(controller, {}, send);
    await expect(result).resolves.toEqual({ root: '/fallback', paths: [] });
    expect(controller.projectFilesFallback).toHaveBeenCalledOnce();
  });
});
