# Scan quoted script prefixes once per reference stream
**Complexity: 3/10** — ~54 added lines, 4 requirements, 5 scenarios (p=4.75)

## Goal

Keep a long line of independent quoted options from delaying agent lint. The current prefix scan repeats the same work even when every path is skipped.

## Requirements

1. Bound the work of the quoted prefix scan by the input length for each ordered stream of references. The review found that the scanner “repeatedly walks a growing line for each separate path.”
2. Skip each joined value containing a dollar sign in its prefix, including a “long series of independently skipped values.”
3. Check a separate quoted path after skipped values at its written position. “A quoted path that is its own word is still checked.”
4. Preserve the prefix visible at each path inside a single-quoted part. The spec says the check applies “whatever quotes the earlier words hold.” A later closing quote cannot change the earlier decision.

## Design decisions

- Give code paths, prose paths and runners their own forward cursors because their offsets advance independently and prose treats apostrophes differently.
- Keep an immutable shell context with a parent for substitutions. Save the context at a qualifying single quote and restore it only once the closing quote and its following delimiter are within the scanned prefix. Add a comment explaining the delayed restoration.
- Reset the context at line breaks and backticks. Retain the fast return for offsets without a joining character.

## Preserved behavior

1. A contraction must not conceal a separate path. Keep “reports a separate quoted path after a contraction and a quoted possessive in prose” passing.
2. An open quote in an earlier span must not carry into the next. Keep “reports a quoted path in a span after one that leaves a quote open” passing.
3. An unknown directory must still suppress its runner name. Keep “does not report a name after a quoted runner whose directory the shell fills in” passing.
4. A quoted directory with spaces must still join to its path. Keep “does not report a path joined to a quoted directory that holds a space” passing.

## Assumptions

1. The path extractor emits offsets in order. `agent-lint/src/markdown/referenced-paths.ts:131` uses `paths.push(token)` as it advances through the text.
2. Runner offsets start a separate pass. `agent-lint/src/rules/missing-script-reference/rule.ts:90` uses `names` after paths.

## Existing functionality

1. Reuse the shell boundaries in `agent-lint/src/rules/missing-script-reference/joined-prefix.ts:8` with `JOINING_CHARS`.
2. Reuse the early dollar check in `agent-lint/src/rules/missing-script-reference/rule.ts:62` with `!prefix.includes('$')`.

## Implementation steps

1. Replace the repeated line walk in `joined-prefix.ts` with a forward prefix reader. Bind readers to each context in `rule.ts` so a sequence of quoted dollar values produces no findings. Run `$janissary/scripts/run.mjs check-diff` and the agent-lint tests, typecheck and lint.
2. Exercise the long line and quote boundaries in `rule.test.ts`. Run `$janissary/scripts/run.mjs check-diff` and the agent-lint tests.
3. State the prefix scan bound in `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Use the synthetic CLI input in `agent-lint/src/rules/missing-script-reference/rule.test.ts`. Check 30,000 independent dollar-prefixed values in one code line and in separate spans on one line for silence. Check a separate missing path after skipped values for its exact position. Check a path inside a single-quoted part and another after it to pin the point where the quote takes effect.

## Out of scope

Changes to script syntax, runner command recognition, Node evaluation detection and suffix matching.

## Verification

### Read-only review

Compare the prefix reader with the ordered callers and the synthetic CLI cases. Check that the cursor advances and that a pending quote only restores its saved context after the closing delimiter. Leave the review checkout untouched.

### Testing in a trusted disposable checkout

Run `$janissary/scripts/run.mjs check-diff`, the agent-lint package tests, typecheck and lint, then `npm run lint:agents` only in a trusted disposable checkout with dependencies prepared. Run `npm --prefix agent-lint test -- -t "independent quoted values"` to exercise the long lines. Both inputs must finish without findings. A timeout or any reported path indicates a regression. Discard the checkout after testing.
