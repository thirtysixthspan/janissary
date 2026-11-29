import type { BackgroundReplyView, PendingAcpReplyNameView } from '../protocol/tab.js';
import type { Tab } from './types.js';

// The command tokens whose replies settle under the exact line that was typed: the `ask`, `tell`,
// and `subagent` prompt commands and the `question` command, with the optional leading slash the
// command bar strips before dispatch. A monitor reply's input starts with `monitor ask`, so it
// keeps no line.
const REPLY_INPUT = /^\s*\/?(?:ask|tell|subagent|question)\b/i;

export function backgroundRepliesFor(tab: Tab): BackgroundReplyView[] {
  return tab.log.flatMap((entry) => {
    if (!entry.background || entry.running) return [];
    return [{
      id: entry.background,
      output: entry.output,
      ...(REPLY_INPUT.test(entry.input) && { line: entry.input }),
      ...(entry.backgroundRecord && { record: entry.backgroundRecord }),
    }];
  });
}

export function pendingAcpReplyNamesFor(tab: Tab): PendingAcpReplyNameView[] {
  return Object.values(tab.runtime?.acpRoles ?? {}).flatMap((state) => {
    const prompt = state?.prompt;
    if (!prompt?.replyId || !prompt.recordName) return [];
    return [{
      id: prompt.replyId,
      name: prompt.recordName,
      ...(prompt.echo !== undefined && { role: prompt.role, echo: prompt.echo }),
    }];
  });
}
