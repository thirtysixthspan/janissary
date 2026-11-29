# Register the batch form in inventories and echo its result

**Complexity: 4/10** — ~45 added lines, 11 existing inventory and assertion files (p=5.22)

## Goal

A typed `question batch` must be recognized as a command, available to agents that already have the other question forms, and echoed exactly once with its answer or cancellation. This subplan wires the parsed batch into the command registry, native ACP inventory, and default roles, and updates the assertions that enumerate every question form. Source plan: `./product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`. It depends on `let-one-question-call-ask-several-questions-at-once-12-question-batch-command.md` for the parser and on `let-one-question-call-ask-several-questions-at-once-6-question-rpc-contracts.md` for answer serialization. It lands before `let-one-question-call-ask-several-questions-at-once-14-mcp-questions-array.md` and `let-one-question-call-ask-several-questions-at-once-15-spec-and-help.md`.

## Requirements

36. When a human submits a typed `question batch` command, the issuing tab's terminal shows the typed command once and the exact JSON object text once beneath it (user answer: "Command + JSON once").
37. When a typed `question batch` is cancelled, the issuing tab's terminal shows `Question cancelled.` (user answer: "Command + JSON once … `Question cancelled.` on cancel").
38. `question batch` is listed in the native ACP command inventory and in each default role that already grants the other `question` forms (feature text: "role/command inventory").

## Design decisions

- Extend the existing `question` command's `match` pattern and samples to admit `question batch`; do not add a second command definition. This follows the one-command-one-definition rule in `ai/guidelines/architecture-principles.md` §5. The command's run path already turns a parsed result into an answer through `runQuestionCommand` and `formatQuestionAnswer`, so the new record shape needs no new echo logic.
- Add the form to `COMMAND_FORMS`, to `NATIVE_ACP_COMMANDS`, and to each default role whose command list contains the four single `question` forms. Leave `ROLES_PAYLOAD_SCHEMA_VERSION` at 4, as the earlier `question pick` addition did, because this is an additive entry in an existing vocabulary.
- Update every assertion that enumerates all `question` forms in the same subplan, so no test is left expecting the old list. The command-echo behavior is pinned by `src/commands/question.test.ts`.
- No UI change is needed: the panel wiring already renders the batch once the command registers it.
- `src/plugins/roles/shared.ts` is 205 raw lines with substantial comments; adding one constant entry leaves it under the 200-line `max-lines` count, so no extraction is needed. `src/commands/question.ts` is 41 lines and stays under the limit after widening the regex and samples.

## Preserved behavior

1. The four single `question` forms keep their entries in the command forms table and the native ACP inventory. Negative assertion: adding `question batch` must not remove or reorder any single form. Test that pins it: `src/commands.test.ts` existing question-forms assertion.

## Assumptions

1. The `question` command matches by a first-line regex and lists samples: `src/commands/question.ts:38` `match: (command_) => /^question\s+(ask|approve|choose|pick)\b/i.test(command_)`.
2. A typed command's answer is appended once through the shared formatter: `src/commands/question.ts:31` `managers.tab.finishRunning(label, answer, { command: command_ });`.
3. Command forms are declared in one record: `src/commands/forms.ts:27` `question: { name: 'question', forms: ['question ask', 'question approve', 'question choose', 'question pick'] }`.
4. The native ACP inventory is one constant: `src/plugins/roles/shared.ts:3` `export const NATIVE_ACP_COMMANDS = [` with the four `question` forms at lines 11 to 14.
5. Two default roles grant the four single forms today: `src/plugins/roles/default-roles.ts:47` and `src/plugins/roles/default-roles.ts:63`.
6. The roles payload schema version is pinned in `src/plugins/roles/shared.ts:1` `export const ROLES_PAYLOAD_SCHEMA_VERSION = 4;`.

## Existing functionality

1. The single command definition whose match pattern widens: `src/commands/question.ts:36` `export const command: Command = {`.
2. The shared command formatter and echo path: `src/commands/question.ts:26` `async function finishQuestion(`.
3. The application command forms table: `src/commands/forms.ts:3` `export const COMMAND_FORMS`.
4. The native command inventory: `src/plugins/roles/shared.ts:3` `export const NATIVE_ACP_COMMANDS`.
5. The default role grants: `src/plugins/roles/default-roles.ts:3` `export const DEFAULT_ROLES`.
6. The tests that enumerate every question form: `src/commands.test.ts:288`, `src/plugins/roles/roles-file.test.ts`, `web/src/plugins/roles/RolesTab.test.tsx`, `src/acp/native-commands.test.ts:20`, `src/acp/ask-role.test.ts:37` and `:43`, and `src/application-commands.test.ts:28`.

## Implementation steps

1. In `src/commands/question.ts`, add `batch` to the match regex and to the samples. In `src/commands/forms.ts`, add `question batch` to the `question` entry's form list. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/plugins/roles/shared.ts`, add `question batch` to `NATIVE_ACP_COMMANDS` and keep the schema version unchanged. In `src/plugins/roles/default-roles.ts`, add the form to the two roles that already grant the four single forms. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update the six named test files that enumerate question forms, and add the typed-command echo and cancel cases in `src/commands/question.test.ts`. Build command: `$janissary/scripts/run.mjs check-diff`; every inventory assertion must agree on the new list.

## UI design

1. None found. This subplan changes command recognition and transcript text; the panel is unchanged.

## Tests

- `src/commands/question.test.ts`: a typed batch echoes the command once and the compact JSON object text once beneath it (Requirement 36); a cancelled batch echoes `Question cancelled.` (Requirement 37).
- `src/plugins/roles/roles-file.test.ts`: `question batch` appears in the inventory and default roles (Requirement 38).
- `src/commands.test.ts`, `web/src/plugins/roles/RolesTab.test.tsx`, `src/acp/native-commands.test.ts`, `src/acp/ask-role.test.ts`, and `src/application-commands.test.ts`: their existing question-form enumeration assertions include `question batch` (Requirement 38).
- `src/commands.test.ts`: the preserved-behavior assertion named above keeps all four single forms in place while including the new one.

## Out of scope

1. The parser and primer; that is `let-one-question-call-ask-several-questions-at-once-12-question-batch-command.md`.
2. MCP tool fields and refusal texts; that is `let-one-question-call-ask-several-questions-at-once-14-mcp-questions-array.md`.
3. Spec and help page updates; that is `let-one-question-call-ask-several-questions-at-once-15-spec-and-help.md`.

## Verification

1. `$janissary/scripts/run.mjs check-diff`.
2. End-to-end check in a running shell tab: type a valid two-question batch. The terminal should show the typed line once and one JSON object keyed by the two ids beneath it, with no duplicate line from a second echo path. Type a second batch and press **Cancel**; the terminal should show `Question cancelled.` once. A failure looks like two typed lines, a plain-string answer where the object should be, or a missing cancellation line.
