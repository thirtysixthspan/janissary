import type { Controller } from '../controller.js';
import type { RpcResults } from '../protocol.js';
import type { CoreRpcCall } from '../protocol/core-rpc.js';
import { isTerminalColors } from '../harness/terminal-colors.js';
import type { RpcHandlers } from './rpc-handlers.js';

async function projectFiles(controller: Controller): Promise<RpcResults['projectFiles']> {
  try {
    return await controller.projectFiles();
  } catch {
    return controller.projectFilesFallback();
  }
}

export const coreHandlers = {
  init: (controller, _params, send) => {
    send(controller.stateEvent());
  },
  command: (controller, params) => {
    if (params.tab === undefined) controller.dispatch(params.text);
    else controller.managers.command.dispatchTo(params.tab, params.text);
  },
  setActiveTab: (controller, params) => {
    controller.setActiveTab(params.index);
  },
  focusTab: (controller, params) => {
    controller.focusTab(params.label);
  },
  closeTab: (controller, params) => {
    controller.closeTab(params.label, params.terminalExited);
  },
  renameTab: (controller, params) => {
    controller.renameTab(params.index, params.title);
  },
  editQueuedCommand: (controller, params) => {
    controller.editQueuedCommand(params.index, params.text, params.tab);
  },
  deleteQueuedCommand: (controller, params) => {
    controller.deleteQueuedCommand(params.index, params.tab);
  },
  moveTab: (controller, params) => {
    controller.moveTab(params.dir);
  },
  moveTabToOtherPane: (controller, params) => {
    controller.moveTabToOtherPane(params.index);
  },
  reorderTab: (controller, params) => {
    controller.reorderTab(params.dir);
  },
  reorderTabTo: (controller, params) => {
    if (params.parentIdentity === undefined) controller.reorderTabTo(params.from, params.to);
    else controller.reorderTabToSibling(params.parentIdentity, params.sourceIdentity, params.destinationIdentity);
  },
  resetAcp: (controller, params) =>
    controller.managers.command.executeCommand(
      'ask-reset', 'ask reset', params.tab, controller.managers.tab.findIndex(params.tab),
    ),
  closeHarnessLaunch: (controller) => {
    controller.closeHarnessLaunch();
  },
  answerQuestion: (controller, params) => {
    controller.answerQuestion(params.tab, params.id, params.answer);
  },
  updateQuestionDraft: (controller, params) => {
    controller.updateQuestionDraft(params.tab, params.id, params.step, params.answers);
  },
  complete: (controller, params) => controller.complete(params.text, params.cursor),
  resize: (controller, params) => {
    controller.resize(params.cols, params.rows);
  },
  ptyInput: (controller, params) => {
    controller.ptyInput(params.id, params.data, params.tab);
  },
  ptyResize: (controller, params) => {
    controller.ptyResize(params.id, params.cols, params.rows, params.tab);
  },
  ptyResync: (controller, params, send) => {
    controller.ptyResync(params.id, send);
  },
  pluginTerminalAttach: (controller, params) => controller.pluginTerminalAttach(params.id, params.tab),
  ptyKill: (controller, params) => {
    controller.ptyKill(params.id);
  },
  reportLayout: (controller, params) => {
    controller.reportLayout(params);
  },
  reportBlockedCommand: (controller, params) => {
    controller.reportBlockedCommand(params.text, params.tab);
  },
  reportTerminalColors: (controller, params) => {
    // Validated at ingress rather than forwarded: these strings end up in a recording's header and
    // are handed to a terminal emulator, and none of them has any business being anything but a
    // plain color. The palette is optional, and `isTerminalColors` treats an absent one as valid,
    // so a client that has none simply sends none.
    const { id, fg, bg, palette } = params;
    if (isTerminalColors({ fg, bg, palette })) controller.reportTerminalColors(id, { fg, bg, palette });
  },
  setDock: (controller, params) => {
    controller.setDock(params.index, params.dock);
  },
  launchShellFor: (controller, params) => {
    controller.launchShellFor(params.label);
  },
  openDiffFor: (controller, params) => {
    controller.openDiffFor(params.label);
  },
  openTranscriptFileFor: (controller, params) => {
    controller.openTranscriptFileFor(params.label);
  },
  openRecordingFor: (controller, params) => {
    controller.openRecordingFor(params.label);
  },
  openMemoryFor: (controller, params) => {
    controller.openMemoryFor(params.label);
  },
  openAcpTranscript: (controller, params) => {
    controller.openAcpTranscript(params.acpRef);
  },
  openConnectionRecord: (controller, params) => {
    controller.openConnectionRecord(params);
  },
  projectFiles: (controller) => projectFiles(controller),
  revealNotifications: (controller) => {
    controller.revealNotifications();
  },
} satisfies RpcHandlers<CoreRpcCall, RpcResults>;
