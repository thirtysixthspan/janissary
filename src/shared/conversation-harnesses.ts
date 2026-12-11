// The conversation harnesses, in picker order. The conversations plugin contract
// (`src/plugins/conversations/shared.ts`) carries an import-free copy of this tuple;
// its parity test pins the two together.
export const CONVERSATION_HARNESSES = ['claude', 'opencode'] as const;

export type ConversationHarness = (typeof CONVERSATION_HARNESSES)[number];
