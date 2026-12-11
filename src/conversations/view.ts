import { MARKDOWN_INSTRUCTION } from '../acp/launch.js';
import type {
  ConversationModelPair,
  ConversationTurnView,
  ConversationWindowView,
} from '../protocol.js';
import type { Conversation } from './store.js';
import { CONVERSATION_HARNESSES } from '../shared/conversation-harnesses.js';

export const CONVERSATION_WINDOW_SIZE = 20;

// The name a conversation carries until something names it. Also what `rename` compares against to
// tell a conversation nobody has named from one somebody has: the first query titles the former and
// leaves the latter alone, which needs no stored flag to decide.
export const DEFAULT_CONVERSATION_TITLE = 'New conversation';

// The longest title a conversation can carry, whichever way it got one — the first line of its first
// query, or a rename.
export const CONVERSATION_TITLE_MAX_LENGTH = 60;

export type ConversationModelsFor = (harness: string) => string[];

export function conversationTitle(query: string): string {
  return (query.split('\n', 1)[0] ?? '').slice(0, CONVERSATION_TITLE_MAX_LENGTH) || DEFAULT_CONVERSATION_TITLE;
}

export function availableConversationModels(modelsFor: ConversationModelsFor): ConversationModelPair[] {
  return CONVERSATION_HARNESSES.flatMap((harness) =>
    modelsFor(harness).map((model) => ({ harness, model })));
}

export function hasConversationModel(pair: ConversationModelPair, modelsFor: ConversationModelsFor): boolean {
  return availableConversationModels(modelsFor).some((candidate) =>
    candidate.harness === pair.harness && candidate.model === pair.model);
}

// The selection a conversation opened with — the `Chat about this` draft — folded into the prompt
// as additional context ahead of the replay: nothing the model should answer, but something the
// submitted prompt should have in view.
export function contextPrompt(
  context: string | undefined,
  query: string,
): string {
  if (context === undefined) return query;
  return [
    'The following text was selected in the application before this prompt and is context for it, not a question on its own:',
    context,
    query,
  ].filter(Boolean).join('\n\n');
}

export function conversationPrompt(
  query: string,
  turns: readonly ConversationTurnView[],
  context?: string,
): string {
  const replay = turns.slice(-CONVERSATION_WINDOW_SIZE).map((turn) =>
    `User: ${turn.query}\n\nAssistant: ${turn.error ?? turn.response}`).join('\n\n');
  return [MARKDOWN_INSTRUCTION, contextPrompt(context, ''), replay, `User: ${query}`]
    .filter(Boolean).join('\n\n');
}

export function conversationWindow(
  conversation: Conversation,
  size: number,
): ConversationWindowView {
  return {
    id: conversation.id,
    title: conversation.title,
    pair: conversation.pair,
    turns: conversation.turns.slice(-size),
    hasOlder: conversation.turns.length > size,
  };
}
