import { randomUUID } from 'node:crypto';
import type { Command, CommandInvocationContext, CommandManagers } from './types.js';
import { runQuestionCommand } from '../question-command.js';
import { appendCommandOutput } from '../command/append.js';

type QuestionReceipt = { replyId: string; kind: 'question' };

// Posts the question and keeps its entry running until the human answers.
function ask(command_: string, label: string, managers: CommandManagers, invocation?: CommandInvocationContext): string | QuestionReceipt | void | Promise<string> {
  if (invocation?.acpTool) return runQuestionCommand(command_, label, managers.questions, invocation.signal);
  const result = runQuestionCommand(command_, label, managers.questions, invocation?.signal);
  if (typeof result === 'string') {
    appendCommandOutput(managers, label, { input: command_, output: result }, invocation);
    return;
  }
  const line = invocation?.line ?? command_;
  managers.tab.startRunning(label, command_);
  if (!invocation?.awaitResult) {
    const receipt: QuestionReceipt = { replyId: randomUUID(), kind: 'question' };
    void finishQuestion(result, command_, label, managers, { replyId: receipt.replyId, line });
    return receipt;
  }
  return finishQuestion(result, command_, label, managers);
}

async function finishQuestion(
  result: Promise<string>, command_: string, label: string, managers: CommandManagers,
  deferred?: { replyId: string; line: string },
): Promise<string> {
  const answer = await result;
  managers.tab.finishRunning(label, answer, { command: command_ });
  if (deferred) managers.tab.append(label, { input: deferred.line, output: answer, background: deferred.replyId });
  return answer;
}

export const command: Command = {
  name: 'question',
  match: (command_) => /^question\s+(ask|approve|choose|pick|batch)\b/i.test(command_),
  samples: ['question ask hello', 'question approve 1', 'question choose 1', 'question pick 1', 'question batch --id a --header A ask "Q"'],
  run: (command_, tab, managers, invocation) => ask(command_, tab.label, managers, invocation),
};
