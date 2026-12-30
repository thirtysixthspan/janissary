# fix(agent-lint): leave a sentence-ending period out of a runner name

**Complexity: 3/10** — ~4 added lines in 1 file, 6 requirements, ~7 test scenarios (p=4.36)

## Goal

Stop `missing-script-reference` from reporting a script that exists because the sentence naming it ends in a period. Fenced prompts, commit messages and shell comments often hold full sentences, so `# Then run ./scripts/run.mjs check-diff.` fails the lint with `Script not found: check-diff.` although the command is right.

## Requirements

1. A runner name followed by a period that ends its run is read without the period, so an existing script is not reported. Entry text: "A runner name in a fenced code block absorbs a sentence-ending period, so an existing script is reported as missing."
2. Several periods at the end, as in `check-diff...`, are all left out. This is the boundary case of the same entry text.
3. A period inside a name stays, so `e2e/session.mjs.` is read as `e2e/session.mjs`. Spec text: "runs through every following letter, digit, `.`, `_`, `-`, and `/`".
4. A missing name before a period is still reported, at its first character and without the period in the message. Entry text: "the only hint is a trailing period in the message".
5. A name whose period runs into a placeholder or a variable, as in `name.$X` and `name.<x>`, still reports nothing. Spec text: "a name directly followed by a placeholder character or `$`".
6. The spec and the README say that periods at the end of a name are left out.

## Design decisions

- `nameAt` matches the whole run as it does now, checks the character after the whole run, and only then drops the periods at its end. Ending the match before the periods instead would make a period the next character in `name.$X`, and the rule would report `name`.
- The trim applies in inline code as well as in fences, because both use the same scanner and no script name ends in a period.
- Only periods are dropped. The other marks that end a sentence or clause, such as `,`, `:`, `;`, `!` and `?`, are already outside the name's character set.

## Preserved behavior

1. A name that runs into a placeholder or a variable is not read. `name-$NAME` must never yield `name-`. Pinned by "yields nothing for a name that is or ends in a placeholder or variable" in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`.
2. A path-shaped name keeps its extension. `e2e/session.mjs` must never be cut at its inner period. Pinned by "yields the name, the runner path, and both offsets for each runner form" in the same file.
3. A missing name in code is reported at the name. Pinned by "reports a missing runner name in inline code and in a fence at the name" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.

## Assumptions

1. The name's character set includes the period: `agent-lint/src/rules/missing-script-reference/runner-names.ts:17`, `const NAME = /[A-Za-z0-9][A-Za-z0-9._/-]*/y`.
2. The name is returned untrimmed: `agent-lint/src/rules/missing-script-reference/runner-names.ts:61`, `return next === '$' || hasPlaceholder(next) ? null : name`.
3. The message and the candidate files both come from the name the scanner returns: `agent-lint/src/rules/missing-script-reference/rule.ts:45`, `nameReference`.

## Existing functionality

1. The name reader: `agent-lint/src/rules/missing-script-reference/runner-names.ts:54`, `nameAt`. Extend it with the trim.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Trim the name.** In `nameAt`, drop the periods at the end of the matched run after the check on the character that follows it. The offset doesn't change.
2. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, say that periods at the end of a name are left out, so a sentence can end with a runner command.

## Tests

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`, by direct call:

- `name.` and `name...` yield `name`, and `e2e/session.mjs.` yields `e2e/session.mjs` (1, 2, 3).
- `name.$NAME` and `name.<x>` yield nothing (5).

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with a fence added at the end of `fixtures/main.md`:

- A shell comment ending in an existing name and a period reports nothing, and one ending in a missing name and a period is reported at the name without the period (1, 4).

## Out of scope

- Absolute paths and the other entries in the pull request backlog.
- Reading a quoted name.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

`nameAt` in `runner-names.ts` trims trailing periods. `runner-names.test.ts` checks that periods inside `e2e/session.mjs` survive. In `fixtures/main.md` lines 49–50, `rule.test.ts` expects only `Script not found: check-dif` at line 50, column 30.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Write a fenced block holding `# Then run ./scripts/run.mjs check-diff.` and `# Then run ./scripts/run.mjs check-dif.` to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `check-dif` is reported, without a period. A finding for `check-diff.` means the fix is wrong. Delete the file afterwards.
