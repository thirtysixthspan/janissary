# Resolve the generic-instruction warning in the plan review checklist

**Complexity: 2/10** — 1 added line, 1 edited file, 4 requirements (p=3.57)

## Goal

`npm run lint:agents` reports one `generic-instruction` warning for the quoted “handle errors” example in the Ambiguity bullet of `ai/tasks/planning/improve-plan.md`. Remove that warning by replacing the example with one that still illustrates a step whose failure behavior is unspecified, so a plan reviewer still has to identify the missing outcome.

## Requirements

1. `npm run lint:agents` no longer reports a `generic-instruction` finding for `ai/tasks/planning/improve-plan.md` — backlog item: “Verify with `npm run lint:agents`”.
2. The replacement example still illustrates missing error behavior: it names failure in vague terms and states no outcome, so the reviewer must still identify what happens on failure as unspecified — backlog item: “still illustrates missing error behavior” and “the reviewer still has to identify unspecified outcomes”.
3. The rest of the Ambiguity bullet keeps its meaning word for word: steps readable two ways, the “update the UI” example, and names left unchosen.
4. Nothing else changes: the generic-instruction rule, its configuration, and every other current lint warning stay as they are.

## Design decisions

- Replace the quoted example with “deal with failures”. It is vague about the outcome in the same way the original was — a plan step saying only that much leaves retrying, reporting, stopping, and continuing all unstated — without using the flagged phrase.
- Do not repair the example by qualifying it, such as by naming a mechanism. A qualified example would state the behavior and obscure the ambiguity the reviewer needs to catch.
- Change only the one quoted example inside the one bullet. The bullet’s structure and remaining wording do not move.

## Preserved behavior

1. A plan reviewer still flags a step whose failure behavior is unspecified. Negative assertion: the replacement example does not tell an implementer what to do when something fails. Checked by reading the bullet, because files under `ai/` have no automated tests.
2. The other Ambiguity checks in the same bullet still apply. Negative assertion: no other clause of the bullet changes. Checked by reading the bullet against its current wording.

## Assumptions

1. The warning is the quoted example in the Ambiguity bullet: `ai/tasks/planning/improve-plan.md:62` `"handle errors"`.
2. The rule reports that phrase unless a qualifier follows it: `agent-lint/src/rules/generic-instruction/rule.ts:58` `qualifiedEntry('handle errors', ['with', 'using', 'via', 'by'], true)`.
3. Automated tests must not cover files under `ai/`: `ai/guidelines/testing-practices.md:7` “files in the repository's `ai/` tree”.

## Existing functionality

1. The Ambiguity bullet being corrected: `ai/tasks/planning/improve-plan.md:62` “vague verbs”.
2. The verification command that reports the warning: `package.json:29` `"lint:agents"`.

## Implementation steps

1. In the Ambiguity bullet in `ai/tasks/planning/improve-plan.md`, replace the quoted example “handle errors” with “deal with failures”, leaving every other word of the bullet unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of files under `ai/`, so the edited instruction is verified by running the agent linter and by reading (see Verification).

## Out of scope

- The other current `lint:agents` warnings in other files, including the `overlong-instruction` findings and the duplicate-block finding.
- Any change to the generic-instruction rule, `agent-lint.config.json`, or a functional spec: linter behavior does not change, only this one instance of flagged wording goes away, so no spec or help documentation update is needed.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Expect exit 0, no error-severity line, and no `generic-instruction` line naming `ai/tasks/planning/improve-plan.md`; warnings in other files may still print.
2. Read the Ambiguity bullet in `ai/tasks/planning/improve-plan.md` and confirm the replacement example names failure without stating an outcome, and that the rest of the bullet is unchanged. A search for the old quoted phrase in that file should find nothing. The edit is incomplete if the example now specifies what to do on failure, or if any other clause of the bullet changed.
