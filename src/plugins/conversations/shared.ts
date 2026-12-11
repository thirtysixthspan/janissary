export const CONVERSATIONS_PAYLOAD_SCHEMA_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Import-free copy of the host tuple in `src/shared/conversation-harnesses.ts`;
// `shared.test.ts` pins the two together.
export const CONVERSATION_HARNESSES = ['claude', 'opencode'] as const;

export type ConversationHarness = (typeof CONVERSATION_HARNESSES)[number];

export type ConversationModelPair = { harness: ConversationHarness; model: string };

function isModelPair(value: unknown): value is ConversationModelPair {
  return isRecord(value)
    && typeof value.harness === 'string'
    && (CONVERSATION_HARNESSES as readonly string[]).includes(value.harness)
    && typeof value.model === 'string';
}
export type ConversationSummary = { id: string; title: string; updatedAt: number };
export type ConversationTurn = {
  query: string;
  response: string;
  pair: ConversationModelPair;
  error?: string;
  streaming?: boolean;
};
export type ConversationWindow = {
  id: string;
  title: string;
  pair: ConversationModelPair;
  turns: ConversationTurn[];
  hasOlder: boolean;
  deleted?: boolean;
};
export type ConversationsData = {
  summaries: ConversationSummary[];
  windows: ConversationWindow[];
  models: ConversationModelPair[];
};
export type ConversationListPayload = { kind: 'list'; entries: ConversationSummary[] };
export type ConversationTabPayload = {
  kind: 'conversation';
  conversation: ConversationWindow;
  models: ConversationModelPair[];
  // Selected text shown in the conversation's history area as context — the `Chat about this`
  // menu entry. Rides the tab payload rather than the conversation record: it is displayed once,
  // consumed as context by the tab's first send, and holds no behavior after the tab closes
  // without sending.
  draftQuery?: string;
};
export type ConversationsPayload = ConversationListPayload | ConversationTabPayload;

function isSummary(value: unknown): value is ConversationSummary {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.title === 'string'
    && typeof value.updatedAt === 'number';
}

function isTurn(value: unknown): value is ConversationTurn {
  return isRecord(value)
    && typeof value.query === 'string'
    && typeof value.response === 'string'
    && isModelPair(value.pair)
    && (value.error === undefined || typeof value.error === 'string')
    && (value.streaming === undefined || typeof value.streaming === 'boolean');
}

function isWindow(value: unknown): value is ConversationWindow {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.title === 'string'
    && isModelPair(value.pair)
    && Array.isArray(value.turns)
    && value.turns.every((turn) => isTurn(turn))
    && typeof value.hasOlder === 'boolean'
    && (value.deleted === undefined || typeof value.deleted === 'boolean');
}

export function isConversationsData(value: unknown): value is ConversationsData {
  return isRecord(value)
    && Array.isArray(value.summaries)
    && value.summaries.every((summary) => isSummary(summary))
    && Array.isArray(value.windows)
    && value.windows.every((window) => isWindow(window))
    && Array.isArray(value.models)
    && value.models.every((pair) => isModelPair(pair));
}

export function isConversationsPayload(value: unknown): value is ConversationsPayload {
  if (!isRecord(value)) return false;
  if (value.kind === 'list') {
    return Array.isArray(value.entries) && value.entries.every((entry) => isSummary(entry));
  }
  return value.kind === 'conversation'
    && (value.draftQuery === undefined || typeof value.draftQuery === 'string')
    && isWindow(value.conversation)
    && Array.isArray(value.models)
    && value.models.every((pair) => isModelPair(pair));
}

export function isSendIntent(value: unknown): value is { query: string } {
  return isRecord(value) && typeof value.query === 'string';
}

export function isSelectModelIntent(value: unknown): value is ConversationModelPair {
  return isModelPair(value);
}

export function isRenameIntent(value: unknown): value is { title: string } {
  return isRecord(value) && typeof value.title === 'string';
}
