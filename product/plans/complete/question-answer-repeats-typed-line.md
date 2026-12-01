# Write a typed question's answer once beneath its command line

**Complexity: 4/10** — ~22 added lines, 5 files, 6 requirements, 6 scenarios (p=5.12)

## Goal

The answer to a typed `question` command repeats its command line in the shell tab whenever any output reached the terminal between the command and the answer, such as a prompt redraw after a resize. The transcript then shows the command twice where `product/specs/agent-questions.md` requires it once. The work item proposed dropping one of the server's transcript writes, but the server log is not what the shell tab draws. The duplicate is written by the shell renderer's reply placement, so this plan changes that placement for typed question answers only, and leaves ACP `ask` and `tell` replies on the rule `product/specs/shell-tab.md` sets for them. Users reading a shell tab see each answered question once, with its answer beneath its command, and nothing else in the transcript changes.

## Requirements

1. The answer to a typed question writes no copy of its command line when the echo of that command was written to the same terminal, however much output has reached the terminal since. Source: "When a submitted answer settles, the issuing tab's terminal shows the typed command once and the exact answer text once beneath it" (`product/specs/agent-questions.md`).
2. The answer to a typed question writes its answer text once, after the output that followed its echo. Source: the same sentence, "the exact answer text once beneath it".
3. A typed question's answer keeps its command line when no echo for that question was written to the terminal, as after the shell terminal is rebuilt. Source: the existing placement rule, that a reply with no echo before it repeats its line (`web/src/plugins/shell/reply-placement.test.ts`, "repeats the line for a reply with no echo before it").
4. A typed question's echo is released when its answer is written, so a later delivery for the same reply id is placed by the terminal's current state and does not continue beneath an echo that already has its answer.
5. The exemption is keyed by the question's reply id and not by the command text, so two typed questions with identical text are each placed by their own id. Source: the existing rule that echoes settle "by id, never by text" (`web/src/plugins/shell/useShellReplyWriters.test.ts`, "settles two echoes of the same line by id, never by text").
6. ACP `ask`, `tell`, and reset replies keep the placement rule in `product/specs/shell-tab.md`: when anything else was written between the echo and the reply, the reply repeats its line beneath a second echo. Source: `product/specs/shell-tab.md`, "If anything else was written in between (shell output, another command's reply, another echo, or a redraw such as zsh's prompt after a resize), the reply is written at the current bottom".

## Design decisions

- Typed question answers are exempt from the repeat rule, because `product/specs/agent-questions.md` states "once" for them and the rule in `product/specs/shell-tab.md` was written for ACP prompts. This follows Assumption 3 and Assumption 4, and `shell-tab.md` gets a sentence saying the exemption exists.
- The fix lives in the shell renderer, not the server transcript, because the terminal draws the duplicate from its own placement state. This follows Assumption 1 and replaces the work item's proposed server-side change.
- The exemption is keyed by the reply id that the question's receipt already carries, so identical command text stays distinct. This follows Assumption 5.
- A typed question's echo keeps having no thinking marker, as it does today, so the change touches placement only and adds no marker behavior.

## Preserved behavior

1. An ACP reply that other output separates from its echo still repeats its line. Negative assertion: it must not continue beneath an echo when output has reached the terminal since. Pinned by `web/src/plugins/shell/reply-placement.test.ts`, "repeats the line when anything reached the terminal after the echo".
2. A reply with no echo before it writes its own line. Negative assertion: it must not omit the line when no echo was written. Pinned by `web/src/plugins/shell/reply-placement.test.ts`, "repeats the line for a reply with no echo before it".
3. An ACP echo whose reply was the last write is skipped once, and a second echo of that line is written. Negative assertion: a reply already written must not gain a second echo of its line. Pinned by `web/src/plugins/shell/reply-placement.test.ts`, "skips the echo of a line whose reply was the last write, once".
4. A repeated ACP echo after intervening output links both markers to the answering record. Negative assertion: the second echo must not be dropped. Pinned by `web/src/plugins/shell/useShellReplyWriters.test.ts`, "repeats the exact echo after intervening output and links both markers to the answering record".

## Assumptions

1. The shell renderer, not the server transcript, draws the duplicate. `web/src/plugins/shell/write-shell-reply.ts` `writeShellReply` calls `placement.reply(line)` and writes the line again when `ReplyPlacement.take` finds no echo whose write count is current, in `web/src/plugins/shell/reply-placement.ts`. The work item's cause was an open question and this plan answers it from that code.
2. Every chunk of terminal output counts as a write between an echo and its reply. `web/src/plugins/shell/useShellTerminal.ts` calls `placement.wrote()` in the attach callback before `terminal.write(data)`.
3. Output such as zsh's prompt redraw reaches the terminal when the layout changes. `product/specs/shell-tab.md` names "a redraw such as zsh's prompt after a resize" as one such write, and `web/src/plugins/shell/useShellTerminal.ts` refits on a `ResizeObserver`. Opening the launcher or the notifications feed changes the layout.
4. A typed question's reply id is the id its receipt carries. `src/commands/question.ts` `finishQuestion` sets `background: deferred.replyId`, and `src/tab/background-replies.ts` reports it as `id: entry.background`, so the id on the answer matches the id on the echo.
5. Question ids are unique within the server process. `src/questions.ts` assigns `question-${this.nextId++}`, so the id released by one answer is never reused by another question.

## Existing functionality

1. `ReplyPlacement` in `web/src/plugins/shell/reply-placement.ts` (class `ReplyPlacement`, methods `echo`, `reply`, `wrote`) already tracks whether an echo is the last write, and is the single place that decides whether a reply repeats its line.
2. `writeShellEcho` in `web/src/plugins/shell/write-shell-reply.ts` already writes an echo through `placement.echo(line)` and returns false when the echo is skipped.
3. `writeShellReply` in `web/src/plugins/shell/write-shell-reply.ts` already decides the line through `placement.reply(line)` and writes the body beneath or after it.
4. `useShellReplyWriters` in `web/src/plugins/shell/useShellReplyWriters.ts` already exposes `echoCommand` and `displayReply`, and already settles by reply id through `replyIds`.
5. `useShellSubmit` in `web/src/plugins/shell/useShellSubmit.ts` already narrows `result.result` with `isQuestionReceipt` and calls `echoCommand(stripped)` for a typed question.
6. The background reply the answer arrives as already carries `line` and `id` through `src/tab/background-replies.ts` (`backgroundRepliesFor`), so the renderer has the reply id at the moment it writes the answer.

## Implementation steps

1. In `web/src/plugins/shell/reply-placement.ts`, `ReplyPlacement` gains a set of question echo ids. `echo` takes an optional question id; when one is given it records the id and always writes the echo, since a question's answer cannot precede its echo. `reply` takes an optional reply id; when that id is in the set it removes the id, clears the last write, counts a write, and returns false. Every other path keeps its current behavior. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. In `web/src/plugins/shell/write-shell-reply.ts`, `writeShellEcho` gains an optional question id that it passes to `placement.echo`, and `writeShellReply` gains an optional reply id that it passes to `placement.reply`. The module stays well under 200 lines. Run `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/plugins/shell/useShellReplyWriters.ts`, `echoCommand` gains an optional question id that it forwards to `writeShellEcho`, and `displayReply` passes the settled reply's id to `writeShellReply`. ACP replies carry ids that are never in the question set, so their path is unchanged. Run `$janissary/scripts/run.mjs check-diff`.
4. In `web/src/plugins/shell/useShellTerminal.ts`, the `echoCommand` member of `ShellTerminalHandle` gains the optional question id. Run `$janissary/scripts/run.mjs check-diff`.
5. In `web/src/plugins/shell/useShellSubmit.ts`, the `echoCommand` input type gains the optional question id, and the typed-question branch passes the receipt's `replyId` as that id. Run `$janissary/scripts/run.mjs check-diff`.
6. Update `product/specs/shell-tab.md`, the paragraph that describes an `ask` reply's placement, with one sentence saying that a typed `question` answer is written once beneath its echo and never repeats its command line, however much output came between. `product/specs/agent-questions.md` already states the "once" rule and needs no change.

## UI design

1. The shell tab's typed `question` command line stays where it is, and its answer appears beneath it exactly once, after any output that followed the command. Nothing new is drawn: no marker, no link, and no label.
2. The answer text keeps its styling and its line breaks, which the existing reply writer already produces.
3. A long run of output between the command and the answer leaves the answer below that output without its command line above it. This is accepted as the cost of showing the command once, and it is recorded under Out of scope.

## Tests

1. In `web/src/plugins/shell/reply-placement.test.ts`, add cases for Requirement 1 (a question reply continues beneath its echo after a write), Requirement 3 (a question reply with no echo repeats its line), and Requirement 4 (a question id is released after its reply, so a second reply for it repeats its line).
2. In `web/src/plugins/shell/write-shell-reply.test.ts`, add a `writeShellReply` case for Requirements 1 and 2: after `writeShellEcho` with a question id and one further write, `writeShellReply` with the same reply id writes only the answer body and reports that it wrote no line of its own.
3. In `web/src/plugins/shell/useShellReplyWriters.test.ts`, add cases for Requirements 1, 2, and 5: a question echo followed by output and then a reply with the matching id writes the body without the line, and two questions with identical text keep separate ids.
4. `web/src/plugins/shell/useShellSubmit.ts` has no unit test file. Its wiring is covered by the type check and by the manual check under Verification, and no new test file is added for it.

## Out of scope

1. The server transcript writes in `src/commands/question.ts` (`finishQuestion`) and `src/tab/transcript/events.ts` are not changed. The work item's proposed server-side change is not made.
2. ACP `ask`, `tell`, and reset placement is not changed, as Requirement 6 states.
3. A reply that arrives after a shell terminal is rebuilt is not changed. It still repeats its line, because the rebuilt terminal has no echo of it.
4. Readability when much output intervenes between a question's command and its answer is not improved. The answer lands at the bottom without its command line above it.
5. Any new help page or change to `help/`, and any change to `documentation/`, is out of scope.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after the last implementation step.
2. Manual check on a running app. Open a shell tab. Type `question batch --id release --header Release choose "Release?" stable beta --id notes --header Notes ask "Notes?" --default none` and submit it, and leave it unanswered. Type `launcher`, press Cmd+T, press Ctrl+G and choose the first tab, and press **Cancel** on step one. In a new shell tab, submit the same batch, click `stable`, press Enter, press **Back**, press **Next**, and press **Submit**. The terminal shows the typed command once and then `{"release":"stable","notes":"none"}` once beneath it. A failure shows the command twice before the JSON, as the work item recorded.
3. Reading check of `product/specs/shell-tab.md`: the paragraph that describes an `ask` reply's placement now carries the exemption sentence, and the sentence still states the repeat rule for ACP replies. A reader who finds only the old rule has found that the spec was not updated.
