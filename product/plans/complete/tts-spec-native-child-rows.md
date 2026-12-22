# Describe the native tts text and tts file rows in the TTS spec

**Complexity: 1/10** — spec-only, 0 production lines and 0 files, 6 requirements (p=2.95)

## Goal

Subplan 15 of the TTS feature added native `tts text` and `tts file` rows under the parentless builtin `tts` row in the commands tab, which changes what a disabled `tts` reports for a child form. The TTS spec still says the commands tab has only the `tts` row and that disabling it refuses every typed `tts` line with `Command is disabled: tts.`, so it contradicts the application-commands spec and the policy tests. This fix rewrites that one paragraph to describe the typed command's behavior with the child rows, so the feature's own spec no longer invites a later change to "fix" the child refusal back to the parent's name.

## Requirements

1. The paragraph says the commands tab has the parentless builtin `tts` row with the native `tts text` and `tts file` rows under it, each with its own Enabled and Agent access settings ("the native `tts text` and `tts file` rows under it, each with its own Enabled and Agent access settings").
2. The paragraph says disabling `tts text` refuses only typed `tts text` lines with `Command is disabled: tts text.` and leaves `tts file` lines running ("disabling `tts text` refuses only typed `tts text` lines with `Command is disabled: tts text.` and leaves `tts file` running").
3. The paragraph says disabling `tts file` is the mirror case ("and the reverse for `tts file`").
4. The paragraph says disabling `tts` refuses a typed `tts text` or `tts file` line through its disabled child row, naming the child, and any other `tts` line, such as bare `tts` or `tts speak x`, with `Command is disabled: tts.` ("disabling `tts` refuses a `tts text` or `tts file` line through its disabled child row, naming the child, and any other `tts` line (bare `tts`, `tts speak x`) with `Command is disabled: tts.`").
5. The paragraph keeps its `[[application-commands]]` link ("Keep the `[[application-commands]]` link").
6. The paragraph describes the typed command only and says nothing about the agent tool's refusals, which subplan 16 adds in its Agent tool section.

## Design decisions

- Edit only the paragraph in `product/specs/tts.md` that begins "The commands tab has a parentless builtin `tts` row"; the entry names that paragraph and no other spec text is stale (Assumption 1).
- Match the wording of the `tts text`/`tts file` paragraph in `product/specs/application-commands.md`, which the entry names as the source of truth (Assumption 2), leaving out its agent-tool clause and its `commands disable agent` sentence so the TTS spec stays on the typed command (Requirement 6).
- Make no code or test change: the behavior already ships and is pinned by the policy tests (Assumptions 3 and 4).

## Preserved behavior

1. A disabled `tts text` row refuses a typed `tts text` line and leaves `tts file` and bare `tts` running; a regression would refuse `tts file` too or name the parent. Pinned by `tts rows > refuses a typed tts text through its disabled native row and leaves tts file running` in `src/native-commands/policy.test.ts`.
2. A disabled `tts` row refuses each child form through the child row and every other `tts` line through `tts`; a regression would report `tts` for a child form. Pinned by `tts rows > refuses every typed tts line when the tts parent is disabled, naming the child for a child form` in `src/native-commands/policy.test.ts`.

## Assumptions

1. `product/specs/tts.md:17` reads "The commands tab has a parentless builtin `tts` row. Disabling it refuses every typed `tts` line with `Command is disabled: tts.`; see [[application-commands]]."
2. `product/specs/application-commands.md:17` reads "The native `tts text` and `tts file` rows have the parent `tts`, the native tool owner `tts`, and their own Enabled and Agent access settings. Disabling `tts text` disables only that row, and refuses the typed `tts text` command with `Command is disabled: tts text.` as well as the agent tool, while typed `tts file` lines keep running; disabling `tts file` is the mirror case. Disabling `tts` disables both: …"
3. `src/native-commands/policy.ts:21` `disabledApplicationCommand` returns the resolved row, the child row for a child form, when its effective setting is disabled, and `src/native-commands/dispatch-policy.ts:17` formats the refusal as "`Command is disabled: ${row.name}.`".
4. `src/native-commands/policy.test.ts:303` `describe('tts rows'` asserts `disabledApplicationCommand('tts text hi', settings)?.name` is `'tts text'` with the `tts` parent disabled, and `'tts'` for `'tts'` and `'tts speak x'`.

## Existing functionality

1. The `tts text`/`tts file` paragraph at `product/specs/application-commands.md:17` ("The native `tts text` and `tts file` rows have the parent `tts`") supplies the wording to match.
2. The `tts rows` describe at `src/native-commands/policy.test.ts:303` already pins the behavior the paragraph describes.

## Implementation steps

1. Rewrite the paragraph at `product/specs/tts.md:17` to state Requirements 1–5: the `tts` row with the native `tts text` and `tts file` rows under it and their own Enabled and Agent access settings; a disabled `tts text` refusing `tts text …` with `Command is disabled: tts text.` while `tts file` runs, and the mirror case; a disabled `tts` refusing a child form through its child row, naming it, and any other `tts` line with `Command is disabled: tts.`; then the `[[application-commands]]` link. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change with no code change, so no test is added or edited. The behavior is already pinned by the `tts rows` and `tts row` describes in `src/native-commands/policy.test.ts`; verify the paragraph by reading it against them.

## Out of scope

- The agent tool's refusals and an Agent tool section in `product/specs/tts.md`, which subplan 16 adds.
- `help/roles.md`, the second pull-request backlog entry.
- `product/specs/application-commands.md`, which already describes the child rows.
- `documentation/user-documentation/` and `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`). Then read the rewritten paragraph in `product/specs/tts.md` against the `tts text`/`tts file` paragraph in `product/specs/application-commands.md` and the `tts rows` tests in `src/native-commands/policy.test.ts`: it must name `Command is disabled: tts text.` and `Command is disabled: tts file.` for the child forms, `Command is disabled: tts.` for bare `tts` and `tts speak x`, the independent Enabled and Agent access settings, and keep the `[[application-commands]]` link. A paragraph that still says every typed `tts` line is refused with `Command is disabled: tts.`, or that mentions the agent tool, is incomplete.
