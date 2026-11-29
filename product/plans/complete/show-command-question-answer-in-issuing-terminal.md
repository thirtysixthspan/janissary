# Show a submitted question answer as command output on the tab that issued the question

**Complexity: 5/10** — ~25 added lines across 3 production files, 8 requirements and 9 test scenarios (p=5.30)

## Goal

A human who types `question ask`, `question approve`, `question choose`, or `question pick` on a shell tab's command line gets a pending panel on that tab, but after submitting there is no answer text in the terminal — only the echoed line and a fresh prompt. This plan makes the settled answer appear once as command output in the issuing tab's terminal, exactly as the feature's verification promises, without changing the answer the agent receives or the MCP result.

## Requirements

1. The description's How to verify says "Command output is exactly `["Body","Conclusion"]`" and the source plan's Verification says "The command output should be exactly `["Body","Conclusion"]`": submitting a command-line `question pick` must write that exact text into the issuing tab's terminal.
2. The same promise covers the other verified answers: a typed alternative writes `something else`, an empty submission writes `[]`, a declaration-order submit writes `["Intro","Conclusion"]`, and `ask`, `approve`, and `choose` write `8080`, `yes`, and `stable`.
3. The answer text must appear exactly once, so a repeated state snapshot carrying the same reply must not write the answer again.
4. The echoed command line must appear exactly once, so rendering the answer must not repeat or duplicate the command head.
5. The answer must reach only the tab that issued the question; other tabs' terminals must not change.
6. A malformed command must keep its current behavior: shared usage text on the issuing command line and no panel.
7. An agent-invoked question (ACP tool or `awaitResult` caller) must keep returning the answer as its string result with no running tab entry and no terminal reply.
8. An MCP `question` result must stay the same compact text, including JSON array text for a `pick` list.

## Design decisions

- A command-line question is a deferred reply, like an ACP prompt: the host echoes the line when it accepts the command and writes the settled answer beneath it later. The answer is delivered through the existing background-reply channel (`appendAcpBackgroundReply` → `backgroundRepliesFor` → `onBackgroundReply` → `displayReply`), not by rendering transcript events into the terminal.
- The deferred reply is signalled by a small receipt object `{ replyId, kind: 'question' }` returned from the command's `run`. The shell's dispatch result already carries an untyped `result`, so no server/client wire schema changes and no `coreResponse` change are needed. The client recognizes the receipt locally and echoes with no ACP marker, because a question has no connection record or ACP role.
- The reply's `input` is the exact typed line (`invocation.line ?? command_`) so `backgroundRepliesFor` can attach it as `line` and `ReplyPlacement` can suppress a duplicate command head. The question word is added to that module's existing input-prefix test alongside `ask`, `tell`, and `subagent`.
- The running transcript entry and its `finishRunning` rewrite stay as they are; the background reply is an additional log entry. Terminal rendering comes from the reply, while the transcript keeps the running-to-settled history.
- `ask`, `approve`, `choose`, and `pick` share one path in `src/commands/question.ts`, so all four kinds and cancellation get the same deferred reply without separate branches.

## Preserved behavior

1. A command-line question marks its tab running and leaves the answer in the tab log. It must not remove that running entry or stop resolving with the answer. Test: `src/commands/question.test.ts` "registers a pending ask question, marks the tab running, and resolves with the answer".
2. An ACP-tool question returns the answer as a string result without a running entry. It must not append a background reply entry or echo to a terminal. Test: `src/commands/question.test.ts` "returns the answer for an ACP invocation without marking the tab running".
3. A cancellation resolves with `Question cancelled.`. It must not resolve with an empty string or a list. Test: `src/commands/question.test.ts` "awaits an answer and resolves cancellation for an invocation-scoped question".
4. A malformed command appends the shared usage text and opens no panel. It must not register a question or return a deferred receipt. Test: `src/commands/question.test.ts` "appends usage text for a malformed command without registering a question or running".
5. An ACP reply with a receipt still draws its running marker and settles to a connection link. It must not be mistaken for a question receipt. Test: `web/src/plugins/shell/ShellTab.test.tsx` "marks an accepted ask, opens the live connection, then links the answering record".
6. An MCP `pick` result stays compact JSON text. It must not gain a terminal reply or a different serialization. Test: `src/mcp/executor.test.ts` "serializes a list answer as compact JSON text in the MCP result".

## Assumptions

1. `src/commands/question.ts:6` declares `ask(command_, label, managers, invocation?)` as the one entry point for every question kind and every invocation route.
2. `src/command/manager.ts:149` holds `let result: unknown;` and the ordinary dispatch branch returns that value as the dispatch reply's `result` without a schema guard.
3. `src/commands/types.ts:42` types `run` as returning `unknown | void | Promise<unknown | void>`, so a receipt object needs no new command contract.
4. `src/tab/background-replies.ts:7` uses `ACP_INPUT` to decide which background log entries carry a `line`, and `question` is not yet in that prefix set.
5. `web/src/plugins/shell/useShellSubmit.ts:88` takes the `coreResponse` branch or `displayReply` branch for every dispatched line; there is no branch for a deferred question yet.
6. `web/src/plugins/shell/reply-placement.ts:30` defines `reply(line)` to skip the command head when the last terminal write was that line's echo.
7. `web/src/plugins/shell/useBackgroundReplies.ts:14` renders every completed reply, including retained replies replayed on later state snapshots, and deduplicates by reply id.

## Existing functionality

1. `src/acp/response.ts:39` provides `appendAcpBackgroundReply`, the existing way to add a log entry with a `background` id.
2. `src/tab/background-replies.ts:9` provides `backgroundRepliesFor`, which projects such entries into `BackgroundReplyView` with an optional `line`.
3. `web/src/plugins/shell/useBackgroundReplies.ts:8` provides `useBackgroundReplies`, which feeds completed replies to the tab's terminal writer.
4. `web/src/plugins/shell/useShellReplyWriters.ts:35` provides `echoCommand`, which writes the command head once and optionally registers a reply marker.
5. `web/src/plugins/shell/reply-placement.ts:13` provides `ReplyPlacement`, which suppresses a repeated command head beneath its own echo.
6. `src/commands/question.ts:21` provides `finishQuestion`, the single await point where every question answer or cancellation is known.

## Implementation steps

1. In `src/commands/question.ts`, mint a reply id with `randomUUID` for a command-line invocation only after the command has been parsed successfully and a running entry has started. Return `{ replyId, kind: 'question' }` from `run` in place of `void` on that path, leaving the malformed-string path, the `awaitResult` path, and the `acpTool` path exactly as they are. Extend `finishQuestion` with the reply id and the exact typed line (`invocation?.line ?? command_`); once the answer settles, after the existing `finishRunning` call, append a log entry with that line, the answer as output, and the reply id as `background`. Keep the file under the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/tab/background-replies.ts`, add `question` to the existing input-prefix test so a question reply carries its exact typed line as `line`, with or without a leading slash and in any case, while monitor and lookalike inputs still carry none. Update the comment that names the matched tokens. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/plugins/shell/useShellSubmit.ts`, add a local guard for the `{ replyId, kind: 'question' }` receipt. In the dispatched branch, keep the `coreResponse` branch and the ordinary `displayReply` branch untouched, and add a question-receipt branch that calls `echoCommand(stripped)` with no ACP receipt. The later background reply then writes the answer beneath that echo without a running marker. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The issuing tab's terminal gains one settled answer line; the pending question panel and its focus behavior do not change.
2. While the question is pending the terminal shows the echoed command line once and a fresh prompt, with no answer text.
3. On submit the answer text appears once beneath that echo, in the same plain text the agent receives — `["Body","Conclusion"]`, `something else`, `[]`, `8080`, `yes`, or `stable`.
4. A repeated snapshot carrying the same reply id writes nothing further, and the command head is not repeated under a reply that follows its own echo.
5. Cancellation writes `Question cancelled.` in the same place; other tabs and a malformed command's usage-text output are unchanged.

## Tests

- `src/commands/question.test.ts`: a command-line `question pick` returns a question receipt from dispatch, keeps no completed background reply before the answer, and after `Questions.answer` produces exactly one background reply whose output is `["Body","Conclusion"]` and whose line is the typed command; also cover a typed answer and an empty list. Requirements 1, 2, 3.
- `src/commands/question.test.ts`: an ACP-tool question still returns a string result with no running entry and no background reply; a cancellation still resolves to `Question cancelled.`; a malformed command still returns usage text and no receipt. Requirements 6, 7 and preserved behavior 1–4.
- `src/tab/background-replies.test.ts`: a `question pick` reply, with or without a slash and in any case, projects its exact input as `line`, while a monitor or lookalike input does not. Requirement 4.
- `web/src/plugins/shell/ShellTab.test.tsx`: submitting a command-line question with a question receipt echoes the line once, then a background reply carrying `["Body","Conclusion"]` writes that exact text once beneath the echo; sending the same reply again writes no duplicate, and an ACP-receipt line still uses its marker path. Requirements 1, 3, 4 and preserved behavior 5.

## Out of scope

- Changing answer serialization, the shared usage text, question validation, or the pending panel and its keyboard behavior.
- Changing `coreResponse`, `ShellAcpReceipt`, the ACP connection-marker path, or the MCP tool and executor.
- Rendering transcript `entry:updated` or `entry:appended` events into any terminal.
- Adding a new wire field, schema version, or plugin capability.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual end-to-end check: launch the app, open a shell tab, and type `question pick "Which sections?" --max 2 --default Intro Intro Body --description "Main text" Conclusion`.

- The panel shows three checkboxes with Intro checked and Submit focused, the "Choose up to 2." hint, and only Clear all.
- Check Body and Conclusion, uncheck Intro, and submit. The terminal must show the command once and the exact text `["Body","Conclusion"]` once beneath it.
- Repeat with a typed `  something else  ` and expect `something else` once; repeat with Clear all and expect `[]` once.
- Run `question ask "Port?"`, `question approve "Deploy?" yes no`, and `question choose "Ship?" --default stable stable beta` and expect `8080`, `yes`, and `stable` once each in the issuing tab.
- From a harness tab, call the MCP `question` tool with `kind: "pick"` and expect the unchanged compact JSON result.

A failure looks like no answer text after the echo, the answer in a different tab, a duplicated command head or answer, or a changed MCP result.
