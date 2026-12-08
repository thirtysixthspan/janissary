# Read OpenCode's bordered composer in the delegated empty-composer check

**Complexity: 5/10** — ~35 added production lines across 3 edited files, 8 requirements, 8 test scenarios (p=5.34)

## Goal

The harness delegation plan promises that OpenCode can be a delegated child or a caller, but the delegated empty-composer check only recognises a composer line that starts with `>`, `❯`, or `›`. Current OpenCode releases draw the input box as `┃` rows above an agent and model row and a `╹▀▀▀` rule, with no marker, so the check never passes for an OpenCode terminal. No delegated prompt, follow-up, event, or caller-routed question is ever written into one, and an OpenCode child sits at `running` with its task never typed. The fix teaches the check to read that box for OpenCode while Claude and Codex keep today's marker rule.

## Requirements

1. For the `opencode` harness, a capture whose last `╹▀` rule has an agent and model `┃` row directly above it, and one or more contiguous `┃` input rows above that holding only whitespace after the `┃`, reads as an empty composer. From the entry: "the composer is empty only when every input row is `┃` followed by whitespace".
2. For `opencode`, an input row holding text after its `┃`, such as `┃  hello`, reads as not empty.
3. For `opencode`, a rule with no `┃` agent row or no `┃` input rows above it reads as not empty. From the entry: "a missing rule or missing input rows still reads as not empty".
4. For `opencode`, a capture with no `╹▀` rule falls back to the marker rule, so the older OpenCode 1.17 ` > ` frame still reads as empty. From the entry: "Keep the marker rule as a fallback so the older `>` OpenCode frame still reads correctly".
5. Claude and Codex captures are read by the marker rule exactly as today.
6. The child delivery gate, the caller event gate, the write-settled check for both the child drain and the caller write queue, and the Claude continuation's composer check all read the composer with the terminal's harness name.
7. A `Delivery` loop over an OpenCode terminal showing an empty bordered composer writes the first prompt.
8. A local OpenCode launch whose child screen shows the bordered composer writes its first prompt after the session selection resolves (the `localLaunch` fixture returns a real OpenCode capture for `opencode`).

## Design decisions

- Pass the harness name as a second argument to `composerEmpty`, taken from `DeliveryTerminal.harnessName`, which every terminal adapter already fills. `deliveryGate` and `eventGate` already hold the terminal. `writeSettled` changes to take the terminal instead of its capture so it can read both, and its two callers already have the terminal in hand.
- Put the OpenCode box reader in its own small module, `src/harness/delegation/opencode-composer.ts`, returning `true`, `false`, or `undefined` when there is no rule, so `composerEmpty` can fall back to the marker rule on `undefined`. This keeps `delivery.ts` focused on the gate and the drain loop.
- Treat a `┃` row as part of the composer box only when its `┃` sits in the same column as the rule's `╹` with only whitespace before it. That keeps the notice box and transcript user-message boxes, which are indented differently in the in-repo frames, from being read as input rows.
- Read only the last rule in the capture, scanning from the bottom, matching how the marker rule reads the last composer line and never earlier quoted output.
- `RunContinuation` only reads the composer for Claude, but it passes its `harnessName` anyway so every caller of `composerEmpty` states the harness.

## Preserved behavior

1. Claude, Codex, and boxed `>` composer shapes keep their verdicts. Existing test: `reads the last composer line of each harness shape` in `src/harness/delegation/delivery.test.ts`. The regression that must never occur: a `❯ half typed` or `│ > hello │` composer read as empty.
2. No capture or no composer line still reads as not empty. Existing test: `is never empty without a capture or a composer line`. The regression: a write landing on a screen the app cannot read.
3. Delivery never writes over an occupied composer. Existing test: `writes nothing while the composer is occupied` in the delivery loop block. The regression: a delegated prompt appended to text the user typed.
4. OpenCode delivery still waits for the session selection and writes nothing on a refusal. Existing tests: `writes the first OpenCode prompt only after the session selection resolves` and `writes nothing and settles failed when the OpenCode selection is refused`. The regression: a prompt typed before the model is applied.
5. Caller writes stay serialized behind a settled empty capture taken after the submit. Existing test: `writes two runs of one caller as two distinct paste-and-Enter writes` in the caller writes block. The regression: two events merged into one submitted prompt.

## Assumptions

1. The gate's composer test reads only the capture today: `src/harness/delegation/delivery.ts:51` "`export function composerEmpty(capture: ScreenCapture | undefined): boolean {`".
2. Every delivery terminal carries its harness name: `src/harness/delegation/delivery.ts:12` "`harnessName: string;`", filled by the local adapter at `src/harness/delegation/local-delivery.ts:25` "`harnessName: harness.name,`".
3. `writeSettled` callers pass the terminal's capture: `src/harness/delegation/delivery.ts:174` "`return writeSettled(terminal?.capture, delivery.writtenAt);`" and `src/harness/delegation/caller-writes.ts:83` "`writeSettled(terminal?.capture, this.writtenAt)`".
4. The continuation already holds the harness name: `src/harness/delegation/continuation.ts:10` "`harnessName: string;`" and reads the composer at `src/harness/delegation/continuation.ts:98` "`!composerEmpty(capture)`".
5. OpenCode 2.x draws the box with no marker, the `┃` column equal to the rule's `╹` column: `src/harness/busy-status.test.ts:60` "`'   ┃',`" above "`'   ┃  Build auto · Hy4 flash Free OpenCode Go · high',`" and "`'   ╹▀▀▀`", and `src/harness/auto-resume.test.ts:307` "`'  ┃',`" three times above the model row and the `'  ╹▀▀▀` rule.
6. OpenCode 1.17 paints a marker: `src/harness/busy-status.test.ts:42` "`' > ',`".
7. The `localLaunch` fixture returns a Claude capture for every harness: `src/harness/delegation/delivery.test.ts` "`latestScreenText: () => capture('❯ ', 1000),`".

## Existing functionality

1. The marker rule `INPUT_MARKER` and its last-line scan in `composerEmpty` (`src/harness/delegation/delivery.ts:48` "`const INPUT_MARKER = /^[\s│▌|]*[>❯›](.*)$/;`") stays as the reader for every harness and the fallback for OpenCode.
2. The in-repo OpenCode frames `OPENCODE_SUBAGENT` (`src/harness/busy-status.test.ts:50`) and `opencodeNoticeScreen` (`src/harness/auto-resume.test.ts:291`) are the shape the new reader and its tests follow.

## Implementation steps

1. Add `src/harness/delegation/opencode-composer.ts` exporting `openCodeComposerEmpty(lines: readonly string[]): boolean | undefined`: find the last line matching a `╹▀` rule after leading whitespace (`undefined` when none), take the rule's `╹` column, require the line directly above to be a `┃` row at that column, then walk the contiguous `┃` rows at that column above it; return `true` only when at least one input row exists and each is blank after its `┃`. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/delivery.ts`, give `composerEmpty` a `harnessName: string` parameter; for `opencode` return the box reader's verdict when it is defined, otherwise use the marker scan. Pass `terminal.harnessName` from `deliveryGate` and `eventGate`. Change `writeSettled` to take `terminal: DeliveryTerminal | undefined` and read `terminal.capture` and `terminal.harnessName`, and update `Delivery.writeLanded`. Correct the `INPUT_MARKER` comment so it no longer claims OpenCode paints `>`. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/caller-writes.ts`, pass `terminal` to `writeSettled`. In `src/harness/delegation/continuation.ts`, pass `this.deps.harnessName` to `composerEmpty`. Update the existing `composerEmpty` test calls to pass a harness name. Build with `$janissary/scripts/run.mjs check-diff`.
4. Add the tests below. Build with `$janissary/scripts/run.mjs check-diff`.
5. Add a sentence to the "Delegated prompt delivery" paragraph of `product/specs/harness.md` saying how OpenCode's composer is read.

## Tests

All in `src/harness/delegation/delivery.test.ts`.

- New in "composer emptiness": an OpenCode 2.x frame shaped like `OPENCODE_SUBAGENT` (one bare `┃` input row) and one shaped like `opencodeNoticeScreen` (three bare `┃` input rows, notice box above at a different indent) read as empty for `opencode`. Requirement 1.
- New: the same frame with a `┃  hello` input row reads as not empty; a rule with a blank line directly above it, and a rule whose only `┃` row is the model row, read as not empty. Requirements 2 and 3.
- New: the 1.17 ` > ` frame reads as empty for `opencode`; the bordered frame read with `claude` stays not empty. Requirements 4 and 5.
- New in "delivery loop": a `Delivery` over an OpenCode terminal showing the empty bordered composer writes the first prompt. Requirements 6 and 7.
- Update `localLaunch` so `latestScreenText` returns the bordered OpenCode capture when the harness is `opencode`; the existing selection-ordering test then proves requirement 8.

## Out of scope

- An OpenCode composer painted with a placeholder hint or with a sidebar's text beside its input rows. Neither appears in the in-repo frames; such a screen reads as not empty and fails closed.
- Changing busy detection, paste framing, or the remote delivery adapters, which already pass the harness name through `DeliveryTerminal`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the new delivery-loop test against the unfixed code: with the old marker-only `composerEmpty`, the OpenCode terminal's gate reports `composerEmpty: false` and no prompt is written, and the updated `localLaunch` selection-ordering test fails on its `toHaveBeenCalledWith('pty-1', 'task')` assertion; after the fix both pass. A live check would launch a delegated OpenCode child from a scratch instance and confirm the task is typed into its composer within a few seconds of the selection settling.
