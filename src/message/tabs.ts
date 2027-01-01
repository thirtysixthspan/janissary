import type { Controller } from '../controller.js';
import type { ClientMessage } from '../protocol.js';
import { unhandledClientMethod } from '../client/message.js';

type TabMessage = Extract<ClientMessage, {
  method: 'openFileNavigatorFor' | 'revealInFileNavigator' | 'fileNavigatorRevealApplied';
}>;

// The tab-tree RPC cases not yet in the core handler map: these open or reveal the file navigator
// for a tab, and have nothing to do with the tab strip cases the core map handles.
export function dispatchTabMessage(controller: Controller, message: TabMessage): unknown {
  switch (message.method) {
    case 'openFileNavigatorFor': { controller.openFileNavigatorFor(message.params.label); break;
    }
    case 'revealInFileNavigator': {
      controller.revealInFileNavigator(message.params.label, message.params.requestOrder); break;
    }
    case 'fileNavigatorRevealApplied': {
      controller.fileNavigatorRevealApplied(message.params.label, message.params.revision); break;
    }
    default: { return unhandledClientMethod(message);
    }
  }
}
