# Refresh help and spec inventories for the batch question form

**Complexity: 1/10** — docs-only repair: 0 production files or lines, 11 stated requirements, 0 new tests or units (p=3.33)

## Goal

The recorded finding states: "The question spec still says the human can issue the same four commands on a command line and three in-app help pages still enumerate the role's question forms and native-command counts as if `question batch` did not exist." The batch form is already implemented and its real inventory is pinned in code and tests. This change brings the user-visible spec paragraph and the three in-app help pages into line with that inventory, so a reader can confirm from them that `question batch` can be typed on the command line and is granted to the default `ask` and `tell` roles. It changes no application behavior and adds no code.

## Requirements

1. The command-line paragraph in `product/specs/agent-questions.md` states five question forms instead of four (existing issue: "The question spec still says the human can issue the same four commands on a command line").
2. The command-line paragraph names `question batch` among the forms a human can type (Proposal: "replace the four-command phrasing in the command-line paragraph with the five question forms including question batch").
3. The command-line paragraph keeps the note that a batch answer is one id-keyed object (Proposal: "keeping the existing note that a batch settles as one id-keyed object").
4. `help/tell.md` states the current native-command totals (Proposal: "In help/tell.md update the native-command totals to the current inventory").
5. `help/tell.md` enumerates `question batch` among the tell role's question forms (Proposal: "and add question batch to the enumerated question forms").
6. `help/ask.md` names `question batch` in the default ask role's command list (Proposal: "In help/ask.md ... add question batch to the default-role command lists").
7. `help/roles.md` names `question batch` in the default role command lists (Proposal: "and help/roles.md add question batch to the default-role command lists").
8. The help total for native commands matches the 29 entries in `NATIVE_ACP_COMMANDS` (Proposal: "Verify against the real counts and grants in src/plugins/roles/shared.ts").
9. The help total for tell grants matches the 28 grants in the default tell role (Proposal: "Verify against the real counts and grants in ... src/plugins/roles/default-roles.ts").
10. No file under `documentation/user-documentation/` or `documentation/developer-documentation/` is edited (Proposal: "Leave documentation/user-documentation/ and documentation/developer-documentation/ untouched").
11. The assertions in `src/plugins/roles/roles-file.test.ts` and `web/src/plugins/roles/RolesTab.test.tsx` keep passing unchanged (Proposal: "whose assertions in ... must keep passing unchanged").

## Design decisions

- The code is the source of truth for every count and grant in the prose. The help totals are corrected to the values the existing tests assert, never the reverse (Requirements 8, 9, 11).
- Only the command-line paragraph of the questions spec changes; the batch paragraphs elsewhere in that spec already describe the form, and the task forbids expanding scope.
- The three help pages keep their existing sentence structure and native-command order. `question batch` is added beside `question choose` and `question pick`, matching the order in `NATIVE_ACP_COMMANDS`.
- The id-keyed object note stays in the spec's command-line paragraph so a reader of that paragraph, not just of the batch section, sees how a batch answer is returned.
- This is a text-only repair. No production module, test, config, or PR description is changed.

## Preserved behavior

1. The native ACP vocabulary stays at 29 entries including `question batch`. Negative assertion: the help prose must not revert to a lower native-command total or omit the batch form. Test: `src/plugins/roles/roles-file.test.ts` "creates eight default roles with the exact ask, tell, and user-interface entries and grants".
2. The default roles keep 21 ask grants and 28 tell grants, both containing `question batch`. Negative assertion: the prose must not still describe the pre-batch inventory or claim tell grants all 29 commands. Test: `web/src/plugins/roles/RolesTab.test.tsx` "hides Add command when all native commands are present, including duplicate and unknown grants".
3. A submitted batch keeps settling as one id-keyed object. Negative assertion: the command-line paragraph must not describe the batch answer as a bare value or leave the result form unstated. Test: `src/commands/question.test.ts` "echoes a typed batch once and its id-keyed JSON answer once beneath it".

## Assumptions

1. The real native vocabulary has 29 entries ending in `notify`: `src/plugins/roles/shared.ts:3` `export const NATIVE_ACP_COMMANDS = [` with `'question batch'` at line 15.
2. The default ask role grants 21 commands and the default tell role grants 28, the latter excluding only `tab`: `src/plugins/roles/default-roles.ts:45` and `src/plugins/roles/default-roles.ts:61`, both listing `'question batch'`.
3. The tests pin those exact numbers and the batch grant: `src/plugins/roles/roles-file.test.ts:102` `expect(file['ask'].commands).toHaveLength(21);` and `src/plugins/roles/roles-file.test.ts:108` `expect(NATIVE_ACP_COMMANDS).toHaveLength(29);`.
4. The client inventory test pins the same vocabulary: `web/src/plugins/roles/RolesTab.test.tsx:173` `expect(NATIVE_ACP_COMMANDS).toHaveLength(29);`.
5. The stale four-command phrasing is confined to one spec paragraph: `product/specs/agent-questions.md:46` "The human can issue the same four commands directly on any tab's command line".
6. The stale totals and question-form list are in one note in the tell help page: `help/tell.md:26` "The default tell role has twenty-seven of the twenty-eight native commands".
7. The two other help pages enumerate role grants in prose only: `help/ask.md:26` and `help/roles.md:17`.

## Existing functionality

1. The authoritative native command list: `src/plugins/roles/shared.ts:3` `NATIVE_ACP_COMMANDS`.
2. The authoritative default role grants: `src/plugins/roles/default-roles.ts:3` `DEFAULT_ROLES`.
3. The server-side assertions that pin counts and grants: `src/plugins/roles/roles-file.test.ts:62` "creates eight default roles with the exact ask, tell, and user-interface entries and grants".
4. The client-side assertion that pins the vocabulary: `web/src/plugins/roles/RolesTab.test.tsx:164` "hides Add command when all native commands are present, including duplicate and unknown grants".
5. The spec's existing id-keyed object note: `product/specs/agent-questions.md:44` "A submitted batch reaches the agent as one compact JSON object keyed by question id".
6. The three in-app help pages' existing grant prose: `help/tell.md:26`, `help/ask.md:26`, and `help/roles.md:17`.

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`.

1. **`product/specs/agent-questions.md` — command-line paragraph.** In the paragraph beginning "The human can issue the same four commands directly on any tab's command line", change the count to five and extend the typed-form enumeration to `question ask`, `question approve`, `question choose`, `question pick`, and `question batch`. In the answer-text sentence, name the id-keyed object returned for a batch next to the `pick` array and the plain-text alternatives, so the "other three kinds" wording stays accurate. Leave the five-line usage note, the cancellation claim, and every other paragraph of the spec byte-for-byte unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. **`help/tell.md` — native totals and question forms.** In the note at line 26, change "twenty-seven of the twenty-eight native commands" to "twenty-eight of the twenty-nine native commands", matching the pinned 29-entry vocabulary and 28-grant tell role. In the same note's enumerated command list, add `batch` after `pick` so the question forms read `question ask, approve, choose, pick, and batch`. Leave the rest of the note and page unchanged. Run `$janissary/scripts/run.mjs check-diff`.
3. **`help/ask.md` and `help/roles.md` — default-role command lists.** In each page's grant sentence, add a short clause naming `question batch` as batching several questions into one panel, placed beside the existing `question choose` and `question pick` clauses so the list follows the native order. Leave every other clause and page unchanged. Run `$janissary/scripts/run.mjs check-diff`.
4. **Source-of-truth cross-check.** Read `src/plugins/roles/shared.ts` and `src/plugins/roles/default-roles.ts` and confirm the prose now says 29 native commands, 21 ask grants, and 28 tell grants, with tell granting every native command except `tab`. Confirm `src/plugins/roles/roles-file.test.ts` and `web/src/plugins/roles/RolesTab.test.tsx` are byte-for-byte unchanged and still pass. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Surface: the in-app help pages `help/ask.md`, `help/tell.md`, and `help/roles.md` gain the batch form in their role-grant prose; no command syntax, key binding, or panel behavior changes.
2. Surface: the `Commands` section of `product/specs/agent-questions.md` reflects five typed question forms and the batch answer shape; no other spec section changes.
3. No component, style, layout, focus behavior, or state is touched, so `help/commands.md` and `help/keys.md` need no change.

## Tests

This plan changes no application behavior and introduces no code, so it introduces no new tests; tests of documentation are not introduced. The existing assertions in `src/plugins/roles/roles-file.test.ts` and `web/src/plugins/roles/RolesTab.test.tsx` already pin the 29-entry vocabulary, the 21 and 28 default grants, and the presence of `question batch` (Requirements 8, 9, 11). They must remain unchanged and keep passing, which is verified by `$janissary/scripts/run.mjs check-diff`.

## Out of scope

1. Any change to production code, tests, configuration, or the PR description.
2. Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
3. Updating native-command counts in other spec files such as `product/specs/application-commands.md`, `product/specs/roles.md`, or `product/specs/harness.md`; this finding names only the questions spec and three help pages.
4. Adding help for behavior that was not already documented.
5. Changing the batch command's syntax, validation, panel, or answer format.

## Verification

1. `$janissary/scripts/run.mjs check-diff`
2. Read `product/specs/agent-questions.md:46` and confirm it says five commands, lists `question ask`, `question approve`, `question choose`, `question pick`, and `question batch` as typable on the command line, and still states that a batch settles as one id-keyed object; a failure is any remaining "four commands", a missing `question batch`, or a batch described as a bare answer.
3. Read `help/tell.md:26` and confirm it reads "twenty-eight of the twenty-nine native commands" and enumerates `question ask, approve, choose, pick, and batch`; a failure is any older total or a question-form list without batch.
4. Read `help/ask.md:26` and `help/roles.md:17` and confirm both name `question batch` in the default-role grants; a failure is either page listing only `ask`, `approve`, `choose`, and `pick`.
5. Count the entries in `src/plugins/roles/shared.ts` and the grants in `src/plugins/roles/default-roles.ts` and confirm the prose totals are 29 native, 21 ask, and 28 tell, with `question batch` present in both roles, while the two inventory test files remain untouched.
