import type { Controller } from '../controller.js';
import type { ClientMessage, RpcResults } from '../protocol.js';
import { dispatchFileNavigatorMessage } from './file-navigator.js';
import { dispatchPluginMessage } from './plugin.js';
import { dispatchEditorMessage } from './editor.js';
import { dispatchTabMessage } from './tabs.js';
import {
  clientReplyMode, unhandledClientMethod,
} from '../client/message.js';
import { errorText } from '../error-text.js';
import { isTerminalColors } from '../harness/terminal-colors.js';
import { settleReply, type Reply } from './reply.js';

async function projectFiles(controller: Controller): Promise<RpcResults['projectFiles']> {
  try {
    return await controller.projectFiles();
  } catch {
    return controller.projectFilesFallback();
  }
}

function dispatch(controller: Controller, message: ClientMessage, send: Reply): unknown {
  switch (message.method) {
    case 'init': { send(controller.stateEvent()); break;
    }
    case 'command':
    case 'setActiveTab':
    case 'focusTab':
    case 'closeTab':
    case 'renameTab':
    case 'editQueuedCommand':
    case 'deleteQueuedCommand':
    case 'moveTab':
    case 'moveTabToOtherPane':
    case 'reorderTab':
    case 'reorderTabTo':
    case 'resetAcp':
    case 'revealNotifications':
    case 'setDock':
    case 'openFileNavigatorFor':
    case 'revealInFileNavigator':
    case 'fileNavigatorRevealApplied':
    case 'launchShellFor':
    case 'openDiffFor':
    case 'openTranscriptFileFor':
    case 'openRecordingFor':
    case 'openMemoryFor':
    case 'openAcpTranscript':
    case 'openConnectionRecord': {
      return dispatchTabMessage(controller, message);
    }
    case 'closeHarnessLaunch': { controller.closeHarnessLaunch(); break;
    }
    case 'closeScheduleLaunch': { controller.closeScheduleLaunch(); break;
    }
    case 'remoteSession': {
      return controller.remoteSession(message.params.action, message.params.label) satisfies RpcResults['remoteSession'];
    }
    case 'answerQuestion': {
      controller.answerQuestion(message.params.tab, message.params.id, message.params.answer);
      break;
    }
    case 'updateQuestionDraft': {
      controller.updateQuestionDraft(
        message.params.tab, message.params.id, message.params.step, message.params.answers,
      );
      break;
    }
    case 'complete': { return controller.complete(message.params.text, message.params.cursor);
    }
    case 'resize': { controller.resize(message.params.cols, message.params.rows); break;
    }
    case 'ptyInput': { controller.ptyInput(message.params.id, message.params.data, message.params.tab); break;
    }
    case 'ptyResize': { controller.ptyResize(message.params.id, message.params.cols, message.params.rows, message.params.tab); break;
    }
    case 'ptyResync': { controller.ptyResync(message.params.id, send); break;
    }
    case 'pluginTerminalAttach': { return controller.pluginTerminalAttach(message.params.id, message.params.tab) satisfies RpcResults['pluginTerminalAttach'];
    }
    case 'ptyKill': { controller.ptyKill(message.params.id); break;
    }
    case 'reportTerminalColors': {
      // Validated at ingress rather than forwarded: these strings end up in a recording's header and
      // are handed to a terminal emulator, and none of them has any business being anything but a
      // plain color. The palette is optional, and `isTerminalColors` treats an absent one as valid,
      // so a client that has none simply sends none.
      const { id, fg, bg, palette } = message.params;
      if (isTerminalColors({ fg, bg, palette })) controller.reportTerminalColors(id, { fg, bg, palette });
      break;
    }
    case 'runSuggestion': { controller.runSuggestion(message.params.id); break;
    }
    case 'rateSuggestion': { controller.rateSuggestion(message.params.id, message.params.up); break;
    }
    case 'resetMonitorContext': { controller.resetMonitorContext(message.params.name); break;
    }
    case 'monitorContextSnapshot': { controller.monitorContextSnapshot(message.params.name); break;
    }
    case 'saveFile': { return controller.saveFile(message.params.url, message.params.content, message.params.expectedHash); }
    case 'defaultMenuSelectionAction':
    case 'runDefaultMenuSelectionAction':
    case 'pluginIntent':
    case 'pluginFailed':
    case 'editorPluginFailed': {
      return dispatchPluginMessage(controller, message);
    }
    case 'editorSync':
    case 'resyncEditorTab':
    case 'renameEditorFile':
    case 'commitEditorFile':
    case 'editorPersonas':
    case 'editorSuggest': {
      return dispatchEditorMessage(controller, message);
    }
    case 'reportLayout': { controller.reportLayout(message.params); break;
    }
    case 'reportBlockedCommand': {
      controller.reportBlockedCommand(message.params.text, message.params.tab); break;
    }
    case 'fileNavigatorToggle':
    case 'fileNavigatorCollapseAll':
    case 'fileNavigatorPull':
    case 'fileNavigatorCommit':
    case 'fileNavigatorNothingToCommit':
    case 'fileNavigatorSetDetail':
    case 'fileNavigatorReroot':
    case 'moveFileNavigatorItem':
    case 'moveFileNavigatorItems':
    case 'deleteFileNavigatorItem':
    case 'deleteFileNavigatorItems':
    case 'pasteFileNavigatorItems':
    case 'reportFileNavigatorSelection':
    case 'renameFileNavigatorItem':
    case 'fileNavigatorSearch':
    case 'revealFileNavigatorItem':
    case 'fileNavigatorOpeners':
    case 'fileNavigatorOpen':
    case 'fileNavigatorServeDirectory':
    case 'fileNavigatorCreateFile':
    case 'fileNavigatorCreateDirectory':
    case 'fileNavigatorSelectionAction':
    case 'runFileNavigatorSelectionAction':
    case 'undoFileNavigatorItem':
    case 'redoFileNavigatorItem': {
      return dispatchFileNavigatorMessage(controller, message);
    }
    case 'projectFiles': {
      return projectFiles(controller);
    }
    default: { return unhandledClientMethod(message);
    }
  }
}

export function handle(controller: Controller, message: ClientMessage, reply: Reply): void {
  const mode = clientReplyMode(message.method);
  if (!mode) return;
  try {
    settleReply(reply, message.id, mode, dispatch(controller, message, reply));
  } catch (error) {
    reply({ t: 'rpc-reply', id: message.id, error: errorText(error) });
  }
}
