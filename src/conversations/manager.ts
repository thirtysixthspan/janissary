import { messageBus, type Subscription } from '../bus.js';
import type { Managers } from '../managers.js';
import { settleInBackground } from '../background.js';
import { notify } from '../notifications/index.js';
import type { ConversationModelPair, ConversationsView } from '../protocol.js';
import { ConversationResponder } from './responder.js';
import { ConversationSessions } from './sessions.js';
import {
  CONVERSATION_SCHEMA_VERSION,
  type Conversation,
  ConversationStore,
} from './store.js';
import {
  availableConversationModels,
  conversationWindow,
  CONVERSATION_TITLE_MAX_LENGTH,
  CONVERSATION_WINDOW_SIZE,
  DEFAULT_CONVERSATION_TITLE,
  hasConversationModel,
} from './view.js';
import { findConversationWorkspaceTarget } from './workspace-target.js';

type ManagerOptions = {
  projectDir?: string;
  store?: ConversationStore;
  sessions?: ConversationSessions;
  now?: () => number;
  reportStorageError?: (id: string, message: string) => void;
};

export class ConversationsManager {
  private readonly store: ConversationStore;
  private readonly now: () => number;
  private readonly responder: ConversationResponder;
  private readonly sessions: ConversationSessions;
  private readonly conversations = new Map<string, Conversation>();
  private readonly windowSizes = new Map<string, number>();
  private readonly tabRemoved: Subscription;

  constructor(private managers: Managers, options: ManagerOptions = {}) {
    this.store = options.store ?? new ConversationStore({ projectDir: options.projectDir });
    this.sessions = options.sessions ?? new ConversationSessions();
    this.now = options.now ?? Date.now;
    this.responder = new ConversationResponder(
      this.store,
      this.sessions,
      this.now,
      () => { this.changed(); },
      (id, message) => {
        const report = options.reportStorageError
          ?? ((conversationId: string, detail: string) => {
            notify(this.managers, 'manual', 'conversations', `Conversation "${conversationId}": ${detail}`);
          });
        report(id, message);
      },
      (harness) => this.managers.models.modelsFor(harness),
    );
    this.tabRemoved = messageBus.on('transcript', 'tab:removed', () => {
      queueMicrotask(() => { this.releaseClosedConversations(); });
    });
  }

  view(): ConversationsView {
    const summaries = new Map(this.store.list().map((summary) => [summary.id, summary]));
    for (const conversation of this.conversations.values()) {
      summaries.set(conversation.id, {
        id: conversation.id, title: conversation.title, updatedAt: conversation.updatedAt,
      });
    }
    return {
      summaries: [...summaries.values()].toSorted((a, b) => b.updatedAt - a.updatedAt),
      windows: [...this.windowSizes.keys()].flatMap((id) => {
        const window = this.window(id);
        return window ? [window] : [];
      }),
      models: availableConversationModels((harness) => this.managers.models.modelsFor(harness)),
    };
  }

  create(id: string): boolean {
    if (this.conversations.has(id) || this.store.read(id) || this.store.hasNewerRecord(id)) return false;
    const remembered = this.store.readLastUsedPair();
    const modelsFor = (harness: string) => this.managers.models.modelsFor(harness);
    const pair = remembered && hasConversationModel(remembered, modelsFor)
      ? remembered
      : availableConversationModels(modelsFor)[0];
    if (!pair) throw new Error('No ACP conversation models configured.');
    const timestamp = this.now();
    this.conversations.set(id, {
      schemaVersion: CONVERSATION_SCHEMA_VERSION,
      id,
      title: DEFAULT_CONVERSATION_TITLE,
      createdAt: timestamp,
      updatedAt: timestamp,
      pair,
      turns: [],
    });
    this.windowSizes.set(id, CONVERSATION_WINDOW_SIZE);
    this.changed();
    return true;
  }

  load(id: string): boolean {
    const conversation = this.get(id);
    if (!conversation) return false;
    this.windowSizes.set(id, CONVERSATION_WINDOW_SIZE);
    return true;
  }

  loadOlder(id: string): void {
    const conversation = this.get(id);
    if (!conversation) return;
    const size = this.windowSizes.get(id) ?? CONVERSATION_WINDOW_SIZE;
    this.windowSizes.set(id, Math.min(
      conversation.turns.length, size + CONVERSATION_WINDOW_SIZE,
    ));
    this.changed();
  }

  send(id: string, query: string, context?: string): boolean {
    const conversation = this.get(id);
    return conversation ? this.responder.send(conversation, query, context) : false;
  }

  cancel(id: string): boolean {
    return this.responder.cancel(id);
  }

  selectModel(id: string, pair: ConversationModelPair): boolean {
    const conversation = this.get(id);
    if (!conversation || !hasConversationModel(pair, (harness) => this.managers.models.modelsFor(harness))) return false;
    this.cancel(id);
    conversation.pair = pair;
    if (this.store.hasRecord(id)) this.store.write(conversation);
    this.store.writeLastUsedPair(pair);
    this.changed();
    return true;
  }

  // Persists on exactly `selectModel`'s terms: a conversation already on disk is rewritten, and one
  // that is not stays that way — a rename is not among the things documented to create the
  // conversation's directory. Either way the new title reaches the tab, its metadata row, and the
  // conversation list, since all three read this record.
  rename(id: string, title: string): boolean {
    const conversation = this.get(id);
    const trimmed = title.trim().slice(0, CONVERSATION_TITLE_MAX_LENGTH);
    if (!conversation || !trimmed) return false;
    conversation.title = trimmed;
    if (this.store.hasRecord(id)) this.store.write(conversation);
    this.changed();
    return true;
  }

  openFiles(id: string): boolean {
    const target = this.workspaceTarget(id);
    if (!target) return false;
    this.managers.fileNavigator.openOrRetarget(target.label);
    return true;
  }

  launchShell(id: string): boolean {
    const target = this.workspaceTarget(id);
    if (!target) return false;
    const tab = this.managers.tab.byLabel(target.label);
    if (!tab) return false;
    tab.workspaceDir = target.workspace;
    settleInBackground(this.managers.plugins.openSibling('shell', { label: target.label, command: 'shell' }));
    return true;
  }

  delete(id: string): void {
    this.cancel(id);
    this.responder.close(id);
    this.conversations.delete(id);
    this.windowSizes.delete(id);
    this.store.delete(id);
    this.changed();
  }

  dispose(): void {
    this.tabRemoved.unsubscribe();
    this.responder.dispose();
  }

  private get(id: string): Conversation | undefined {
    const existing = this.conversations.get(id);
    if (existing) return existing;
    const stored = this.store.read(id);
    if (stored) this.conversations.set(id, stored);
    return stored;
  }

  private window(id: string) {
    const conversation = this.get(id);
    if (!conversation) return;
    const size = this.windowSizes.get(id) ?? CONVERSATION_WINDOW_SIZE;
    return conversationWindow(conversation, size);
  }

  private workspaceTarget(id: string): { label: string; workspace: string } | undefined {
    return findConversationWorkspaceTarget(this.managers, this.store, id, this.get(id));
  }

  // A conversation no open tab shows lets go of everything it held for that tab: a reply still
  // streaming is cancelled, the ACP session kept alive between turns is ended, and its window stops
  // being sent. Reopening the conversation loads it again, and its next query starts a new session.
  private releaseClosedConversations(): void {
    const held = new Set([...this.windowSizes.keys(), ...this.responder.ids(), ...this.sessions.ids()]);
    let released = false;
    for (const id of held) {
      const open = this.managers.tab.tabs.some((tab) =>
        tab.plugin?.id === 'conversations' && tab.plugin.instanceKey === id);
      if (open) continue;
      this.cancel(id);
      if (this.windowSizes.delete(id)) released = true;
    }
    if (released) this.changed();
  }

  private changed(): void {
    messageBus.emit('conversations', { type: 'changed' });
  }
}
