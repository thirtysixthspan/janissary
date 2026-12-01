# Add a Memory checkbox to the New harness dialog that follows the MCP server setting

**Complexity: 5/10** — ~14 added production lines, 3 edited files, 14 requirements, 14 scenarios (p=5.67)

## Goal

This is subplan 12 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. The New harness dialog gains a **Memory (--no-memory to disable)** checkbox right after **MCP server**. It starts checked on a fresh app run. It follows MCP: it clears and disables when MCP is switched off or Offline is checked, and it is checked again when MCP turns back on. When the box is unchecked while MCP is on, the command the dialog builds carries `--no-memory`, which is how a user turns memory off for a launch.

This is client-only work. It depends on `shared-orchestration-scoped-agent-memory-10-local-memory-launch.md`, which adds the server's `--no-memory` parse. The command built here is only valid once that parse exists. Subplan 10 is the first subplan that accepts the flag, so this subplan must land after it.

## Requirements

1. The dialog shows a checkbox labeled `Memory (--no-memory to disable)` directly after the `MCP server (--no-mcp to disable)` checkbox (source requirement 58, which gives this label and placement as the user's answer).
2. The Memory label uses the `harness-launch-check` class, as the MCP label does (source UI design item 6).
3. On a fresh app run the Memory checkbox starts checked (source requirement 58, "a checked Memory checkbox").
4. Unchecking MCP server clears the Memory checkbox (source requirement 59).
5. Unchecking MCP server disables the Memory input and gives its label the `disabled` class (source requirement 59, "clears and disables"; the same state the MCP label takes).
6. Checking Offline clears the Memory checkbox (source requirement 59).
7. Checking Offline disables the Memory input and gives its label the `disabled` class (source requirement 59).
8. Turning MCP back on re-checks the Memory checkbox, whether MCP server is checked directly or Offline is unchecked (source requirement 60, "Re-enabling MCP in the dialog re-checks Memory").
9. While MCP stays off, the Memory checkbox stays cleared and disabled, whatever other field changes (source requirement 60, "restores when MCP is re-enabled").
10. With MCP server checked, Offline unchecked, and Memory unchecked, the built command contains `--no-memory` (source requirement 61).
11. With MCP server unchecked, the built command contains no `--no-memory` (source requirement 61, "while MCP is off the command carries no --no-memory").
12. With Offline checked, the built command contains no `--no-memory` (source requirement 61; Offline forces MCP off, so this is the same rule as requirement 11 reached another way).
13. Tab moves from MCP server to Memory, because the checkbox follows MCP server in document order (source UI design item 7).
14. Reopening the dialog within the same app run restores an unchecked Memory box, as it restores every other selection (`product/specs/harness.md:98`; see Design decisions).

## Design decisions

- The Memory value is a boolean field `memory` on `HarnessLaunchFields`, defaulted to `true` in `initialFields` (Assumptions 1 and 2). It lives in the same fields object as `mcp`, so the dialog's existing update path and its command builder both see it.
- Memory follows MCP through the update rule in the selection module, which already holds the two MCP lines (Assumptions 3 and 4). The memory lines run after those two. After any patch, memory is `false` when the resulting MCP value is off. Memory becomes `true` when MCP goes from off to on, which happens when MCP server is checked or when Offline is unchecked. Any other change leaves memory alone, so a user who unchecks Memory keeps it unchecked while MCP stays on.
- The Memory input and its label are disabled by `fields.mcp` being false, not by the existing `mcpEnabled` constant (Assumptions 5 and 6). `mcpEnabled` tracks Offline only, and unchecking MCP server alone must also disable Memory.
- The builder appends `--no-memory` directly after the `--no-mcp` line, under `fields.mcp && !fields.offline && !fields.memory` (Assumption 7). All three terms are needed. `fields.mcp` stops the flag under MCP off, because memory is `false` whenever MCP is off and `!fields.memory` alone would be true there. `!fields.offline` matches the `--no-mcp` rule.
- Memory is remembered across reopen like every other dialog selection (Assumption 9). The dialog keeps its selections for the app run, so an unchecked Memory box stays unchecked on reopen until the user checks it or MCP is cycled. "Starts checked" applies to a fresh app run. The source plan does not say whether a reopen should restart checked, so this plan follows the dialog's existing rule for all fields. This is recorded under Open for a human to confirm.
- The label text is the user's wording verbatim (source requirement 58).
- Dependency: this subplan lands after `shared-orchestration-scoped-agent-memory-10-local-memory-launch.md`, which adds the `--no-memory` parse beside the existing `--no-mcp` parse (Assumption 8). No code here depends on a later subplan. Subplan `shared-orchestration-scoped-agent-memory-11-memory-flag-display.md` is not needed to build. The manual check in Verification reads its flag.

## Preserved behavior

1. Unchecking MCP server still appends `--no-mcp` and nothing else to the Create command. Negative assertion: no `--no-memory` appears in that command. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "unchecking the MCP server checkbox appends --no-mcp to the built command", which expects `harness claude --no-mcp --no-auto-resume`.
2. Checking Offline still clears and disables the MCP server checkbox. Negative assertion: MCP server stays checked and enabled while Offline is checked. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "checking Offline clears and disables the MCP server checkbox".
3. Unchecking Offline still re-enables and re-checks the MCP server checkbox. Negative assertion: MCP server stays disabled once Offline is unchecked. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "unchecking Offline re-enables and rechecks the MCP server checkbox".
4. An Offline launch still carries no `--no-mcp`, even when MCP was cleared. Negative assertion: the command contains neither `--no-mcp` nor `--no-memory`. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "adds no --no-mcp to an offline command even when the MCP checkbox was cleared", which expects `harness claude --offline --no-auto-resume`.
5. A default launch, with MCP on and Memory on, builds no MCP flag. Negative assertion: the command contains neither `--no-mcp` nor `--no-memory`. Pinned by `web/src/harness/harness-launch-command.test.ts` "appends nothing for the MCP server when it is on, since that is the default".
6. Escape still cancels the dialog without submitting a command. Negative assertion: no `command` request is sent. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "Escape closes the dialog without submitting a command".

## Assumptions

1. The launch fields type holds MCP as a boolean: `web/src/harness/harness-launch-command.ts:15` `mcp: boolean;`, inside `export type HarnessLaunchFields = {` at line 2.
2. The initial fields default MCP to on: `web/src/harness/harness-launch-selection.ts:18` `browser: true, mcp: true,`.
3. Offline forces MCP off in the update rule: `web/src/harness/harness-launch-selection.ts:40` `if (next.offline) next.mcp = false;`.
4. Unchecking Offline turns MCP back on in the update rule: `web/src/harness/harness-launch-selection.ts:41` `else if (patch.offline !== undefined && previous.offline) next.mcp = true;`.
5. The dialog's MCP enable flag depends only on Offline: `web/src/harness/HarnessLaunchDialog.tsx:37` `const mcpEnabled = !fields.offline;`.
6. The MCP label takes the `disabled` class from that flag: `web/src/harness/HarnessLaunchDialog.tsx:85` `harness-launch-check${mcpEnabled ? '' : ' disabled'}`.
7. The builder adds `--no-mcp` when MCP is off and Offline is off: `web/src/harness/harness-launch-command.ts:35` `if (!fields.mcp && !fields.offline) parts.push('--no-mcp');`.
8. The server's parser reads the MCP-off flag case-insensitively: `src/harness/command-parse.ts:122` `const mcp = tokens.every((t) => t.toLowerCase() !== '--no-mcp');`. Subplan 10 adds the matching `--no-memory` parse beside it.
9. The dialog reuses its remembered fields on reopen: `web/src/harness/HarnessLaunchDialog.tsx:27` `const initial = remembered ?? initialFields(view);`, where `remembered` is the module-level value at line 15.
10. Escape cancels the launch dialog: `web/src/shared/use-launch-dialog.ts:20` `if (e.key === 'Escape') { e.preventDefault(); cancel(); }`.
11. A disabled launch-form label is greyed: `web/src/theme.css:734` `.harness-launch-form label.harness-launch-check.disabled { color: var(--muted); }`.
12. The dialog's only submit path builds its text from the fields: `web/src/harness/useHarnessLaunchActions.ts:11` `client.send({ method: 'command', params: { text: buildHarnessLaunchCommand(fields) } });`.

## Existing functionality

1. The MCP checkbox markup this subplan copies: `web/src/harness/HarnessLaunchDialog.tsx:85` `harness-launch-check${mcpEnabled ? '' : ' disabled'}`, spanning lines 85 to 93.
2. The field update rule the memory lines extend: `web/src/harness/harness-launch-selection.ts:29` `export function nextFields(`.
3. The field type the memory field joins: `web/src/harness/harness-launch-command.ts:2` `export type HarnessLaunchFields = {`.
4. The initial field defaults: `web/src/harness/harness-launch-selection.ts:15` `export function initialFields(view: HarnessLaunchView): HarnessLaunchFields {`.
5. The command builder the `--no-memory` push joins: `web/src/harness/harness-launch-command.ts:28` `export function buildHarnessLaunchCommand(fields: HarnessLaunchFields): string {`.
6. The remembered-selection mechanism the reopen behavior uses: `web/src/harness/HarnessLaunchDialog.tsx:15` `let remembered: HarnessLaunchFields | null = null;`.
7. The checkbox styling class: `web/src/theme.css:733` `.harness-launch-form label.harness-launch-check {`.

## Implementation steps

Each step names `$janissary/scripts/run.mjs check-diff` as its build command and the check that proves it green, and each leaves the tree green on its own. The steps land in this order.

1. **Fields and rule.** In `web/src/harness/harness-launch-command.ts`, add `memory: boolean;` to `HarnessLaunchFields` directly after `mcp` (line 15), with a one-line comment that it is the `--no-memory` opt-out and is false whenever MCP is off. Add the builder push directly after the `--no-mcp` line (line 35), under the condition in Design decisions. In `web/src/harness/harness-launch-selection.ts`, add `memory: true` to the object `initialFields` returns (line 18). Extend `nextFields` with the two memory rules after the two MCP lines (lines 40 and 41), as Design decisions describes. In `web/src/harness/harness-launch-command.test.ts`, add `memory: true` to the `fields()` helper (line 6), because the helper builds a full `HarnessLaunchFields` literal and will not typecheck without it. Add the three builder cases from Tests. Build and check with `$janissary/scripts/run.mjs check-diff`. The dialog does not yet render the field, so the default output is unchanged.
2. **Dialog checkbox and spec.** In `web/src/harness/HarnessLaunchDialog.tsx`, add a Memory label block directly after the MCP label block (lines 85 to 93), in the same shape. Its input is `checked` from `fields.memory` and changes through `update({ memory: ... })`. Its input is disabled, and its label takes the `disabled` class, when `fields.mcp` is false. The label text is Requirement 1's text. Add the dialog cases from Tests to `web/src/harness/HarnessLaunchDialog.test.tsx`, beside the MCP cases at lines 270 to 310. Update `product/specs/harness.md`: add **Memory** (`--no-memory` to opt out) to the toggle list at line 67, and add its start state, its clear and disable rule, and its re-check to the MCP paragraph at lines 78 to 81. Build and check with `$janissary/scripts/run.mjs check-diff`.

The file list is `web/src/harness/harness-launch-command.ts`, `web/src/harness/harness-launch-selection.ts`, `web/src/harness/HarnessLaunchDialog.tsx`, their tests `web/src/harness/harness-launch-command.test.ts` and `web/src/harness/HarnessLaunchDialog.test.tsx`, and `product/specs/harness.md`. The three production files are about 35, 27, and 124 counted lines, so none nears the 200-line limit.

## UI design

1. The Memory checkbox sits directly under MCP server in the launch form, using the form's existing column layout and gap, with no extra wrapper.
2. Its initial state is checked on a fresh app run. It is cleared and disabled when MCP server is unchecked or Offline is checked, and checked again when MCP turns back on (source UI design item 6).
3. When the input is disabled, its label takes the `disabled` class and greys like the MCP label does (Assumption 11).
4. Keyboard and accessibility: the accessible name is the label text, Tab reaches it directly after MCP server, Escape still cancels (Preserved behavior 6), and no key binding is added (source UI design item 7).
5. Empty and error states: none apply. A disabled box is shown, not hidden.

## Tests

Test names are the new cases. Each ties back to the requirement it covers.

- `web/src/harness/HarnessLaunchDialog.test.tsx`, beside the MCP cases:
  - The Memory label reads `Memory (--no-memory to disable)`, follows the MCP label, and has the `harness-launch-check` class (requirements 1 and 2).
  - Memory starts checked on a fresh dialog (requirement 3).
  - Unchecking MCP server clears Memory and disables it, with the `disabled` class on its label (requirements 4 and 5).
  - Checking Offline clears Memory and disables it (requirements 6 and 7).
  - Checking MCP server again after it was off re-checks Memory (requirement 8).
  - Unchecking Offline re-checks Memory (requirement 8).
  - With MCP server off, editing the Label field leaves Memory cleared and disabled (requirement 9).
  - Unchecking Memory with MCP on adds `--no-memory` to the Create command (requirement 10).
  - Unchecking Memory and then checking Offline builds a command with `--offline` and no `--no-memory` (requirement 12).
  - Tab order: in the checkbox order, Memory directly follows MCP server (requirement 13).
  - Reopen: an unchecked Memory box stays unchecked when the dialog is rendered again, using the two-render pattern of "remembers the E2E browser checkbox across reopen" (requirement 14). The file's `beforeEach` already resets the remembered state.
- `web/src/harness/harness-launch-command.test.ts`, beside the MCP cases at lines 52 to 62:
  - MCP on, Offline off, and memory off builds `harness claude --no-memory` (requirement 10).
  - MCP off and memory off builds `harness claude --no-mcp`, with no `--no-memory` (requirement 11).
  - Offline on and memory off builds `harness claude --offline`, with no `--no-memory` (requirement 12).
- The existing MCP and Escape cases in both files pass without edits (Preserved behavior 1 to 6).

## Out of scope

- The server's `--no-memory` parse and the launch path, which belong to `shared-orchestration-scoped-agent-memory-10-local-memory-launch.md`.
- The Memory flag shown on the tab, which belongs to `shared-orchestration-scoped-agent-memory-11-memory-flag-display.md`.
- A keyboard shortcut for the checkbox (source UI design item 7 says none is added).
- Changing how the dialog remembers selections in general. Memory follows the existing rule for every selection, with no special case.
- Persisting Memory across app restarts. The dialog's selections live in memory for one app run only.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after step 1 and again after step 2.
2. Reading check: open `web/src/harness/harness-launch-selection.ts` and confirm the two memory rules run after the two MCP lines in `nextFields` and that no memory rule assigns `mcp`. Open `web/src/harness/harness-launch-command.ts` and confirm the `--no-memory` push sits directly after the `--no-mcp` push and its condition is `fields.mcp && !fields.offline && !fields.memory`. Open `web/src/harness/HarnessLaunchDialog.tsx` and confirm the Memory input's `disabled` reads `fields.mcp`, not `mcpEnabled`. A failure looks like `--no-memory` under Offline, or a Memory input that stays enabled while MCP server is unchecked.
3. Concrete manual check: start the app and type `harness` in a tab to open New harness. Expect a **Memory (--no-memory to disable)** checkbox under **MCP server**, checked. Uncheck **MCP server** and expect **Memory** to clear and grey out. Check **MCP server** and expect **Memory** to check again. Uncheck **Memory**, leave **MCP server** on, and click Create with `claude`. Expect the new harness tab to show no Memory flag (subplan 11), and `echo $JANISSARY_MEMORY` in the harness to print an empty line. Launch again with **Memory** checked, and expect the lit Memory flag and a lowercase UUID in the variable. A failure looks like a Memory flag or a UUID on a launch made with the box unchecked, or **Memory** still checked and enabled while **MCP server** is off.
