# Remove ACP prompt markers from the shell transcript
**Complexity: 3/10** — Four production files, three requirements, and eleven verification scenarios (p=4.80).

## Goal

Keep the shell transcript focused on ACP command echoes and replies. Follow live activity and inspect retained conversations through Connections.

## Requirements

1. Apply “remove the thinking and spinner” to typed and queued `ask` and `tell` prompts and to ACP prompts delivered with a supplied echo.
2. Apply “remove … see though process” to settled replies, including replies that follow a repeated echo after intervening output. Render replies without space reserved for a marker.
3. Write a supplied echo only once while its prompt is pending, including across updated snapshots. Render the settled reply independently.

## Design decisions

- Draw transcript decorations only for receipts that identify a durable record via `kind: 'record'`.
- Track written role echoes by reply ID until settlement so the server can continue to project supplied echoes without generating repeat writes.

## Preserved behavior

1. A subagent receipt opens its durable record while running and after completion. `marks a subagent dispatch by its durable record, ignores a fresh-id start, then links on completion` guards against closing or retargeting that marker on the start notice.
2. A settled reply received before its dispatch response produces one echo. `writes no late echo for an ACP reply that arrived before its dispatch answer` guards against a duplicate reset line.
3. A typed question keeps its single echo even when output intervenes. `writes a typed question answer beneath its echo once, after output came between` guards against repeating the question line.

## Assumptions

1. `src/plugins/shell/shared.ts:107` defines `ShellAcpReceipt` with distinct role and durable-record variants. The backlog refers to role prompts such as `ask` and `tell`.

## Existing functionality

1. `web/src/plugins/shell/useShellReplyWriters.ts:34` exposes `echoCommand` for typed and queued dispatches and calls it for eligible pending snapshots.
2. `web/src/plugins/shell/reply-placement.ts:43` uses `reply()` to decide whether a reply needs to repeat its command line.
3. `product/specs/connections-tab.md:39` describes the connections popup opening a live role's record or a retained record.

## Implementation steps

1. Restrict `reply-markers.ts` to durable-record decorations and update `useShellReplyWriters.ts` to track undecorated role echoes until settlement. Remove the shell label passed solely for the role marker from `useShellTerminal.ts` and `useShellTabTerminal.ts`. Run `$janissary/scripts/run.mjs check-diff` with the issue workflow's quiet diff invocation.
2. Update the shell component and writer tests, then update `product/specs/shell-tab.md`, `product/specs/acp.md`, and the existing ask, tell, shell, and ACP documentation to match. Run `$janissary/scripts/run.mjs check-diff` with the issue workflow's quiet diff invocation.

## UI design

1. In the shell transcript, show the existing command echo and fresh shell prompt while ACP runs. Place the answer in the existing Markdown output beneath the applicable echo, without a reserved marker row. Use the existing Connections controls to open activity. The shell command bar retains its usual focus and keyboard behavior.

## Tests

- In `ShellTab.test.tsx`, cover a typed ask with no intervening output, a typed tell with intervening output, concurrent prompts, a refusal, a queued ask, and a supplied echo.
- In `useShellReplyWriters.test.ts`, verify standard Markdown placement for ACP replies, pending snapshots with delayed fields or duplicate IDs, and settled replies received before a pending echo or before terminal reattachment. Retain the record marker lifecycle coverage.

## Out of scope

Subagent decorations, ACP session and record handling, and styling the connections popup.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch shell with a configured ACP model, run `ask Reply with one sentence`, then `tell Reply with one sentence` with `echo intervening` while tell runs. Expect each reply beneath its command, a repeated tell line after the intervening output, and no inline ACP decorations. Any `Thinking` label, spinner, `see thought process` link, or reserved marker gap on those prompts is a failure.
