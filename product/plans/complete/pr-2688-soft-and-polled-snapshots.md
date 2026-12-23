# Report snapshot matchers on soft and polled assertions

**Complexity: 2/10** — ~3 added lines, 1 production file, 3 requirements, 10 scenarios (p=4.04)

## Goal

Resolve a review finding on pull request 2688: "The snapshot ban does not report a snapshot matcher called on a soft assertion." The plan for that pull request, `product/plans/complete/vitest-test-lint-layer.md`, asks for snapshot matchers in test files to be reported. The ban should cover every form in which Vitest accepts a snapshot matcher, so that no snapshot enters the suite with lint green.

## Requirements

1. Each of the five snapshot matchers is reported when called on `expect.soft(...)`, directly or after `resolves` or `rejects` ("The same holds for the other four snapshot matchers and for a soft assertion combined with `resolves` or `rejects`").
2. `toMatchFileSnapshot` is reported when called on `expect.poll(...)` ("Check whether `expect.poll(...)` and a `.not` modifier also escape the ban, and cover whichever Vitest supports with these matchers").
3. A soft or polled assertion on a specific value is not reported, and the existing snapshot message is unchanged.

## Design decisions

- Extend the prefix list that builds `restrictedMatchers` in `eslint.test-lint.mjs` with `soft.`, `soft.resolves.`, `soft.rejects.`, and `poll.`. The rule matches the whole chain (see Assumption 1), so each form needs its own prefix.
- Apply `poll.` to all five matchers, although Vitest runs only `toMatchFileSnapshot` with it (see Assumption 3). One prefix list for every matcher is simpler, and the other four fail at runtime anyway.
- Leave out `.not` and `poll` with `resolves` or `rejects`. Vitest throws on both (see Assumptions 2 and 4), so neither can bring a snapshot into the suite.

## Preserved behavior

1. The bare, `resolves`, and `rejects` forms are still reported with the same message. Regression to prevent: the new prefixes replace the old ones. Pinned by `src/eslint-test-lint.test.ts` "rejects %s as a snapshot".

## Assumptions

1. The rule compares the whole chain, and the parser keeps `soft` and `poll` in it: `node_modules/@vitest/eslint-plugin/dist/index.mjs:3333` `return chain === restriction;` and `:1735` `members: typeLessParsedVitestFnCall.members.slice(0, matcherIndex + 1)`.
2. A negated snapshot matcher throws: `node_modules/vitest/dist/chunks/index.C4tKZ0yW.js:7729` `cannot be used with "not"`.
3. `expect.poll` refuses the other four snapshot matchers, and its list omits `toMatchFileSnapshot`: `node_modules/vitest/dist/chunks/index.C4tKZ0yW.js:7499` `const unsupported = [`.
4. `expect.poll` refuses `resolves` and `rejects`: `node_modules/vitest/dist/chunks/index.C4tKZ0yW.js:2439` `expect.poll() is not supported in combination with .resolves`.

## Existing functionality

1. The list of matchers and the prefixes applied to it: `eslint.test-lint.mjs` `const restrictedMatchers = Object.fromEntries(`.

## Implementation steps

1. In `eslint.test-lint.mjs`, extend the prefix list and say in its comment which forms are left out and why. Add the cases to `src/eslint-test-lint.test.ts`. For example, `expect.soft(value).toMatchSnapshot();` gives "Snapshot assertions are not used in this repository; assert the specific values instead.", and `expect.soft(value).toBe(1);` gives no report. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

All in `src/eslint-test-lint.test.ts`:

- "rejects %s as a snapshot" gains one case for each of the five matchers on `expect.soft`, one each for a soft `resolves` and a soft `rejects` (requirement 1), and one for a polled `toMatchFileSnapshot` (requirement 2). All eight fail without the new prefixes.
- "allows %s on a specific value" covers `expect.soft(value).toBe(1)` and `expect.poll(read).toBe(1)` (requirement 3).

## Out of scope

- `product/specs/testing.md`, which already says that snapshot matchers are reported without naming an exception.
- `eslint-suppressions.json`. The suite has no snapshot assertions, so the baseline doesn't change.
- The other review finding recorded in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npx eslint .` from the repository root. Expect exit 0 with no errors and no change to `eslint-suppressions.json`. A snapshot error would mean that the suite does use one of the newly covered forms.
