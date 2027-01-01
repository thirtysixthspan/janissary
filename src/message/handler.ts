import type { Controller } from '../controller.js';
import type { ClientMessage, RpcResults } from '../protocol.js';
import { dispatchFileNavigatorMessage } from './file-navigator.js';
import { dispatchTabMessage } from './tabs.js';
import { coreHandlers } from './core-rpc.js';
import { editorHandlers } from './editor.js';
import { pluginHandlers } from './plugin.js';
import {
  clientReplyMode, unhandledClientMethod,
} from '../client/message.js';
import { errorText } from '../error-text.js';
import { settleReply, type Reply } from './reply.js';

const handlers = {
  ...coreHandlers,
  ...editorHandlers,
  ...pluginHandlers,
};

function dispatch(controller: Controller, message: ClientMessage, send: Reply): unknown {
  if (Object.hasOwn(handlers, message.method)) {
    const handler = handlers[message.method as keyof typeof handlers] as (
      controller: Controller, params: never, send: Reply,
    ) => unknown;
    return handler(controller, message.params as never, send);
  }
  switch (message.method) {
    case 'openFileNavigatorFor':
    case 'revealInFileNavigator':
    case 'fileNavigatorRevealApplied': {
      return dispatchTabMessage(controller, message);
    }
    case 'closeScheduleLaunch': { controller.closeScheduleLaunch(); break;
    }
    case 'remoteSession': {
      return controller.remoteSession(message.params.action, message.params.label) satisfies RpcResults['remoteSession'];
    }
    case 'runSuggestion': { controller.runSuggestion(message.params.id); break;
    }
    case 'rateSuggestion': { controller.rateSuggestion(message.params.id, message.params.up); break;
    }
    case 'resetMonitorContext': { controller.resetMonitorContext(message.params.name); break;
    }
    case 'monitorContextSnapshot': { controller.monitorContextSnapshot(message.params.name); break;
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
    default: { return unhandledClientMethod(message as never);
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
