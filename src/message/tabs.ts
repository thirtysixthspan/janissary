import type { Controller } from '../controller.js';
import type { ClientMessage } from '../protocol.js';
import { unhandledClientMethod } from '../client/message.js';

type TabMessage = Extract<ClientMessage, {
  method: 'command' | 'setActiveTab' | 'focusTab' | 'closeTab' | 'renameTab'
    | 'editQueuedCommand' | 'deleteQueuedCommand' | 'moveTab' | 'moveTabToOtherPane'
    | 'reorderTab' | 'reorderTabTo' | 'resetAcp' | 'revealNotifications'
    | 'setDock' | 'openFileNavigatorFor' | 'revealInFileNavigator' | 'fileNavigatorRevealApplied' | 'launchShellFor' | 'openDiffFor'
    | 'openTranscriptFileFor' | 'openAcpTranscript' | 'openConnectionRecord' | 'openRecordingFor' | 'openMemoryFor';
}>;

// The tab-tree RPC cases, split out of the main dispatcher to keep both files focused: these act on
// the tab strip itself — which tab is active, where it sits, what it is called, and which tab a
// launch or a transcript opens — and have nothing to do with the pty, editor, plugin and
// file-navigator cases the dispatcher's other arms handle.
export function dispatchTabMessage(controller: Controller, message: TabMessage): unknown {
  switch (message.method) {
    case 'command': {
      if (message.params.tab === undefined) controller.dispatch(message.params.text);
      else controller.managers.command.dispatchTo(message.params.tab, message.params.text);
      break;
    }
    case 'setActiveTab': { controller.setActiveTab(message.params.index); break;
    }
    case 'focusTab': { controller.focusTab(message.params.label); break;
    }
     case 'closeTab': { controller.closeTab(message.params.label, message.params.terminalExited); break;
    }
    case 'renameTab': { controller.renameTab(message.params.index, message.params.title); break;
    }
    case 'editQueuedCommand': {
      controller.editQueuedCommand(message.params.index, message.params.text, message.params.tab); break;
    }
    case 'deleteQueuedCommand': { controller.deleteQueuedCommand(message.params.index, message.params.tab); break;
    }
    case 'moveTab': { controller.moveTab(message.params.dir); break;
    }
    case 'moveTabToOtherPane': { controller.moveTabToOtherPane(message.params.index); break;
    }
    case 'reorderTab': { controller.reorderTab(message.params.dir); break;
    }
    case 'reorderTabTo': {
      if (message.params.parentIdentity === undefined) controller.reorderTabTo(message.params.from, message.params.to);
      else controller.reorderTabToSibling(message.params.parentIdentity, message.params.sourceIdentity, message.params.destinationIdentity);
      break;
    }
    case 'resetAcp': {
      const label = message.params.tab;
      return controller.managers.command.executeCommand('ask-reset', 'ask reset', label, controller.managers.tab.findIndex(label));
    }
    case 'revealNotifications': { controller.revealNotifications(); break;
    }
    case 'setDock': { controller.setDock(message.params.index, message.params.dock); break;
    }
    case 'openFileNavigatorFor': { controller.openFileNavigatorFor(message.params.label); break;
    }
    case 'revealInFileNavigator': {
      controller.revealInFileNavigator(message.params.label, message.params.requestOrder); break;
    }
    case 'fileNavigatorRevealApplied': {
      controller.fileNavigatorRevealApplied(message.params.label, message.params.revision); break;
    }

    case 'launchShellFor': { controller.launchShellFor(message.params.label); break;
    }

    case 'openDiffFor': { controller.openDiffFor(message.params.label); break;
    }

    case 'openTranscriptFileFor': { controller.openTranscriptFileFor(message.params.label); break;
    }
    case 'openAcpTranscript': { controller.openAcpTranscript(message.params.acpRef); break;
    }
    case 'openConnectionRecord': { controller.openConnectionRecord(message.params); break;
    }
    case 'openRecordingFor': { controller.openRecordingFor(message.params.label); break;
    }
    case 'openMemoryFor': { controller.openMemoryFor(message.params.label); break;
    }
    default: { return unhandledClientMethod(message);
    }
  }
}
