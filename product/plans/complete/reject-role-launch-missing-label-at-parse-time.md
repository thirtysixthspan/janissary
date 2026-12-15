# Reject an interactive role launch whose `as` label is missing at parse time

**Complexity: 2/10** — ~3 added production lines, 1 file, 4 requirements, 5 scenarios, no new units (p=3.97), driven by the requirement and scenario counts for a one-helper parse check

## Goal

A typed `harness --role <name>` command ending in `as` with no label currently parses and then fails every role entry's launch construction with the ordinary label usage error, so the walk exhausts and posts an every-model-failed account with a launch-refused notification instead of returning the one role usage line an ordinary harness launch returns for the same mistake. This change refuses that malformed command inside the parser, before any role resolution or tab opens, so the person is told to correct the command rather than to debug the role and its models. The backlog entry that asks for this reads: "Handle a missing label on the interactive role command at parse time instead of reporting every role entry as failed."

## Requirements

1. An interactive role command whose first `as` in the remaining tokens has no following token returns the one role usage line `Usage: harness --role <name> [options].` at parse time and produces no role launch.
2. An interactive role command whose first `as` is followed only by the empty token left where the blanked saved-host `on` operand stood returns the same one role usage line at parse time and produces no role launch.
3. An interactive role command whose `as` is followed by a present label token still parses as a role launch untouched, including a label that is a harness name.
4. The refusal happens before role resolution or any tab opens: the parse error is the command's error string, and no walk, tab, or exhaustion account is started for a command refused under Requirements 1 or 2.

## Design decisions

- Extend `parseRoleLaunch` in `src/harness/command-parse.ts` beside its existing label-position calculation: when the first `as` in the remaining tokens has no following token, or that following token is empty, return the `roleUsage` error the helper already returns for a missing role name and for harness, model, and effort conflicts. No new usage line, helper, or module is added.
- Keep the check at the label position the harness-name conflict scan already spares, so a harness-named label stays spared and a present label still passes untouched; a label token that is present but empty because the saved-host operand was blanked is not a present label.
- Leave per-attempt launch construction in `src/harness/role-tab-attempt.ts` and the walker's startup-refusal advance in `src/harness/role-tab-walk.ts` unchanged: genuine per-entry refusals keep their current behavior, and this change only stops a command-wide parse error from being lowered into one refusal per entry.

## Preserved behavior

1. A role launch carrying a present `as` label, including a harness-named label, still parses with that label in its tokens. The regression that must never occur is a present or harness-named label being refused as missing. Representative existing test: `does not treat a role or label named like a harness as a conflict` in `src/harness/command-parse.test.ts`.
2. A role launch whose saved-host operand was blanked in the scan tokens, with no `as` clause, still parses as a role launch carrying the blanked operand token. The regression that must never occur is the blanked `on` operand by itself being read as a missing label. Representative existing test: `parses the on clause in any position, blanking its operand in the tokens` in `src/harness/command-parse.test.ts`.
3. An ordinary harness launch ending in `as` with no label still returns the ordinary launch usage line, not the role usage line. The regression that must never occur is the role check leaking into the harness-name form. Representative existing test: `errors when as has no label` in `src/harness/command-parse.test.ts`.
4. Genuine per-entry startup refusals during an interactive role walk still advance through the entries and exhaust with the walker account and launch-refused notification. The regression that must never occur is a genuine per-entry refusal being refused at parse time, or the walk losing its exhaustion account. Representative existing test: `leaves no walk tab open on exhaustion by mixed endings, posting the walker account to the creator transcript and notifications` in `src/harness/manager.test.ts`.

## Assumptions

1. The role helper already owns the one role usage line and the label position: `roleUsage` is built at `src/harness/command-parse.ts:173` — `const roleUsage = usage('harness --role <name> [options].');` — and `asIndex`/`labelIndex` are calculated at `src/harness/command-parse.ts:180` — `const asIndex = rest.findIndex((t) => t.toLowerCase() === 'as');`.
2. The ordinary launch already refuses a missing label at parse time with its own usage line: `src/harness/command-parse.ts:158` — `if (!label) return { error: usage(\`harness <${HARNESS_NAMES.join('|')}> as <label>.\`) };` in `parseHarnessFlags`.
3. The saved-host operand is blanked position-preservingly in the scan copy: `src/harness/command-parse.ts:115` — `return tokens.map((token, position) => (position === index + 1 ? '' : token));` in `withoutOnOperand`, so an empty token can stand where a label would be read after earlier clause removal.
4. The group clause is removed from the scan tokens before the role helper runs, and that removal can splice an `as` directly before a blanked operand token: `findGroupClause` returns the spliced tokens at `src/harness/command-parse.ts:80` — `return { tokens: [...tokens.slice(0, index), ...tokens.slice(index + 3)], group };`, called before `parseRoleLaunch` at `src/harness/command-parse.ts:253`.
5. A parse error stops the command before the walk starts, while a parsed role launch goes straight to the walker: `src/harness/manager.ts:102` — `if ('error' in parsed) return parsed.error;` precedes the role branch at `src/harness/manager.ts:107` — `return this.roleWalks.start(parsed, invocation, originLabel, ...)`.
6. The per-entry failure today comes from re-running the ordinary flag parser per attempt: `src/harness/role-tab-attempt.ts:87` — `const flags = parseHarnessFlags(withoutUnsupportedPreferences(variant.tokens, entry.harness), entry.harness, remote);` inside `buildRoleAttemptLaunch`.
7. The parser file stays under the counted-line limit after this change, so no extraction is needed: the limit is `max: 200` with blank lines and comments skipped at `eslint.config.mjs:62` — `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`.

## Existing functionality

1. `parseRoleLaunch` in `src/harness/command-parse.ts:167` already returns the one role usage error for a missing role name and for harness, model, and effort conflicts, and already calculates the label position its harness-name conflict scan spares; the missing-label check reuses both in place.
2. The `usage` helper at `src/harness/command-parse.ts:46` — `function usage(body: string): string` — escapes the placeholders of every usage line, so returning the existing `roleUsage` keeps the rendered error identical to today's role conflicts.
3. `parseHarnessFlags` at `src/harness/command-parse.ts:155` already treats a missing or empty token after `as` as no label for an ordinary launch, which is the per-attempt error the walk currently repeats; the role parser applying the same emptiness test at parse time makes the two forms agree on what counts as a missing label.
4. `HarnessManager.run` at `src/harness/manager.ts:100` already returns a parse error as the command's error string before any role branch runs, so no manager or walker change is needed for the refusal to reach the creator transcript with no tab opened.

## Implementation steps

1. Add the failing parse cases first in the `--role` form block of `src/harness/command-parse.test.ts`: a trailing `as` and an `as` followed only by the blanked saved-host operand token (reached through the group-clause splice in Assumption 4), each asserting the returned error equals the one role usage line and that no role launch is produced. Build with `$janissary/scripts/run.mjs check-diff` and confirm the new cases fail against the current parser for the role-launch reason, not a harness error.
2. In `parseRoleLaunch` in `src/harness/command-parse.ts`, beside the existing `labelIndex` calculation, return `{ error: roleUsage }` when an `as` token is present and the token at the label position is absent or empty, before the harness-name conflict scan and before any role launch is returned. Update the helper's comment only where it describes the conflicts it returns, to name the missing label alongside them. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness.md` in the Custom tab label (`as <label>`) section with one factual sentence: on the `harness --role <name>` form, `as` with no following label returns the role usage line before any role resolution or tab opens, instead of walking the role's entries. Build with `$janissary/scripts/run.mjs check-diff`. No `help/` page describes the `--role` form's missing-label error today, so no help page changes in this fix.

## UI design

1. The creator tab's transcript is the only affected surface: a mistyped `harness --role <name> as` command now shows the single role usage line there, exactly as an ordinary malformed launch shows its usage line, and no harness tab opens, closes, or changes focus. No new surface, tab kind, control, or key binding is added.

## Tests

- `src/harness/command-parse.test.ts`, `--role` form block: `harness --role planning as` returns `{ error: roleUsage }` and no role launch (Requirement 1); `harness --role planning as in group on devbox`, whose scan tokens after group removal leave `as` followed only by the blanked saved-host operand, returns `{ error: roleUsage }` and no role launch (Requirement 2); the existing present-label and harness-named-label cases keep passing unchanged (Requirement 3, Preserved behavior 1).
- Existing tests that must keep passing unchanged through the diff check: `parses the on clause in any position, blanking its operand in the tokens` and `errors when as has no label` in `src/harness/command-parse.test.ts` (Preserved behavior 2 and 3), and `leaves no walk tab open on exhaustion by mixed endings, posting the walker account to the creator transcript and notifications` in `src/harness/manager.test.ts` (Preserved behavior 4, Requirement 4).

## Out of scope

- Any change to per-attempt launch construction, the walker's startup-refusal advance, or the exhaustion account for genuine per-entry refusals.
- Documenting the `--role` command form as a whole in `product/specs/harness.md` or `help/harness.md`; that remains owned by the ready specs-and-help subplan for the accept-role feature, and this fix adds only the missing-label sentence named in step 3.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; user and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan, and the resolved entry asks for no documentation change, so no documentation-backlog refile is needed.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development) after each implementation step. Manual check: type `harness --role <name> as` for a role with enabled entries and confirm the creator transcript shows only `Usage: harness --role <name> [options].` with no tab opening and no every-model-failed account; type `harness --role <name> as bot` and confirm the walk opens as today; a visible failure is any tab opening, exhaustion account, or launch-refused notification for the label-less command.
