import type { Managers } from '../managers.js';
import type { TabPluginTopicAction } from './api/topics/index.js';

export function actOnConversations(
  managers: Managers, action: Extract<TabPluginTopicAction, { topic: 'conversations' }>,
): void {
  switch (action.action) {
    // The draft the `Chat about this` entry pasted never reaches the record: it rides the tab
    // payload the activating plugin builds beside this call, so `create` stays id-only here.
    case 'create': { managers.conversations.create(action.id); return; }
    case 'load': { managers.conversations.load(action.id); return; }
    case 'loadOlder': { managers.conversations.loadOlder(action.id); return; }
    case 'send': {
      managers.conversations.send(action.id, action.query, action.context);
      return;
    }
    case 'cancel': { managers.conversations.cancel(action.id); return; }
    case 'openFiles': { managers.conversations.openFiles(action.id); return; }
    case 'launchShell': { managers.conversations.launchShell(action.id); return; }
    case 'selectModel': {
      managers.conversations.selectModel(action.id, {
        harness: action.harness, model: action.model,
      });
      return;
    }
    case 'rename': { managers.conversations.rename(action.id, action.title); return; }
    case 'delete': { managers.conversations.delete(action.id); }
  }
}
