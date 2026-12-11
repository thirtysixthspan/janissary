import {
  CONVERSATION_HARNESSES,
  type ConversationHarness,
  type ConversationModelPair,
} from '@shared/plugins/conversations/shared';

export function pairValue(harness: string, model: string): string {
  return `${harness}:${model}`;
}

export function pairFromValue(value: string): ConversationModelPair {
  const separator = value.indexOf(':');
  return {
    harness: value.slice(0, separator) as ConversationModelPair['harness'],
    model: value.slice(separator + 1),
  };
}

// The model list grouped into the optgroups the dropdown renders, one per harness that has models,
// in the fixed harness order.
export function modelGroups(models: ConversationModelPair[]): {
  harness: ConversationHarness;
  models: ConversationModelPair[];
}[] {
  return CONVERSATION_HARNESSES.map((harness) => ({
    harness,
    models: models.filter((pair) => pair.harness === harness),
  })).filter((group) => group.models.length > 0);
}
