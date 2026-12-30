# Locate script runners in one forward pass
**Complexity: 2/10** — 7 added lines in one file and three test scenarios (p=3.61)

## Goal

The runner locator repeatedly scans the same undelimited text before rejecting non-runner substrings. A long word can delay linting even when it contains no command.

## Requirements

1. Honor “The lint identifies runner names and first arguments in one pass through the document.” Locating candidates takes work proportional to the input length even when one word repeats the runner text with or without slashes.
2. Reject “non-runner substrings” inside a word without recording a name or an argument offset. A later command still yields its full directory and absolute offsets.

## Design decisions

- Track the start of the current word as the cursor passes each script delimiter. Check for the runner only at that start or after a slash. This keeps the directory intact for nested paths and avoids walking back to a delimiter.
- Use long synthetic words and assert the scanner output without imposing a clock deadline.

## Preserved behavior

1. Keep quoted runner paths and their offsets. A closing quote must never become part of the directory or prevent the name from being read. The test “reads a name after a runner path in double or single quotes” in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts` covers both quote styles.
2. Keep prose argument offsets and command filtering. A prose name must never become a code name. The test “collects code names and the paths to skip across code and prose” in the same file covers this distinction.

## Assumptions

1. The locator runs before the code check in `agent-lint/src/rules/missing-script-reference/runner-names.ts:53`, `runnerPositions(text)`.
2. A slash permits a nested runner without ending its directory in `agent-lint/src/rules/missing-script-reference/runner-names.ts:37`, `text[at - 1] !== '/'`.

## Existing functionality

1. Reuse `isScriptDelimiter` in `agent-lint/src/markdown/referenced-paths.ts:28` to recognize the same word boundaries.
2. Keep `runnerEnd` in `agent-lint/src/rules/missing-script-reference/runner-names.ts:29` for matching quotes.

## Implementation steps

1. Replace the backward search in `runnerPositions` with a forward cursor and remove `runStart`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the scanner cases below and run `$janissary/scripts/run.mjs check-diff`.
3. Clarify the single pass in `product/specs/agent-lint.md` and run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`, check that a long uninterrupted word yields no names or argument offsets, that repeated slash-separated runner segments without arguments yield neither, and that a separate nested command after a long word retains its directory and both offsets.

## Out of scope

Command parsing, module imports, quoted path prefixes and filesystem lookup.

## Verification

### Read-only review

Trace the cursor in `runner-names.ts` and compare the three inputs in `runner-names.test.ts` with the spec. A backward walk per match or a directory truncated at a slash would violate the requirements.

### Testing in a trusted disposable checkout

Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package tests, typecheck and lint. Run `npm run lint:agents` and expect no findings. From the root, measure the scanner on a word with 1,000, 2,000 and 4,000 repetitions.

```sh
node --input-type=module -e 'import {scanRunners} from "./agent-lint/dist/rules/missing-script-reference/runner-names.js"; for (const n of [1000,2000,4000]) {const text="x".concat("scripts/run.mjs".repeat(n)); const start=performance.now(); const {names,argumentOffsets}=scanRunners(text,()=>false); console.log(n,names.length,argumentOffsets.size,Math.round(performance.now()-start),"ms")}'
```

Expect zero names and offsets at each size. Repeated fourfold increases in elapsed time as the word doubles would warrant checking for another backward scan.
