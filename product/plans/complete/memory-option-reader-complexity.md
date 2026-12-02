# Bring the memory option reader under the cognitive-complexity limit and stop listing the terminator as an option name

**Complexity: 3/10** — ~25 added production lines, 1 file edited, 4 requirements, 4 behavior-pinning scenarios (p=4.34)

## Goal

The literal terminator change added a terminator branch, an `&&` condition, and a nested guard to the single token loop in `readOptions` in `src/memory/command-args.ts`, which lifts its cognitive complexity from about 14 to about 19 against the `sonarjs/cognitive-complexity` limit of 15. The same change listed the bare `--` in the `record` and `search` entries of the per-action option-name table as if it were an option, a spelling that is harmless only because the terminator branch runs before the option branch. This repair splits the per-token step out of the loop and moves the terminator out of the option-name table, with no change to how any memory form parses.

## Requirements

1. `readOptions` is back under the `sonarjs/cognitive-complexity` limit of 15, and so is every other function in `src/memory/command-args.ts`.
2. The per-action option table holds only real option names, so `--` is no longer an entry in it.
3. Which actions accept a literal tail is declared separately from the option names, naming `record` and `search`.
4. Every observable parse result is unchanged, including the usage result for an unknown `--` option and for a terminator in an action that does not accept one.

## Design decisions

- The loop body becomes a helper that takes the read state, the grammar for the action, the pending option, the token, and the tokens after it, and returns the next pending option, a stop signal, or a refusal. `readOptions` is then the loop plus the final pending and no-refs check. This follows the entry's proposal.
- The allowed option names and the literal-tail flag travel together as one small grammar object, so the helper keeps five parameters rather than six.
- The literal-tail actions are a constant list beside the option table, rather than a sentinel entry inside it, so `startOption` never sees the terminator.
- The helper keeps the existing branch order: a pending value first, the terminator second, an option third, a positional last. That order is what lets a value-taking option read `--` as its value.

## Preserved behavior

1. An option's value is read whatever its text, including `--`, and a terminator after it is still the terminator. It must not end the option early or read the value as the terminator. Pinned by `src/memory/command.test.ts` "lets an option value be the terminator text and still reads the terminator after it".
2. A terminator with nothing after it, a second terminator, or a word on each side of it is refused with the usage text. It must not parse to content with an empty or partial tail. Pinned by "returns the usage text for %s" in the literal terminator group.
3. A bare `--` in `get`, `update`, `remove`, `list`, and `open` is an unknown option and returns the usage text. It must not be read as a terminator there. Pinned by "returns the usage text for %s" with `memory get <id> -- 1`.
4. An unknown `--` option returns the usage text. Pinned by "returns the usage text for %s" with `memory record <id> --color red "x"`.
5. Option order, repeated options, and `--no-refs` rules are unchanged. Pinned by "accepts options in any order after the store id" and the refusals group.

## Assumptions

1. The token loop is `src/memory/command-args.ts` `function readOptions(tokens: string[], allowed: readonly string[]): Read | undefined {`.
2. The option table holds the terminator today: `src/memory/command-args.ts` `record: ['--title', '--ref', '--'],`.
3. The only caller of `readOptions` is `src/memory/command-args.ts` `const read = readOptions(rest, OPTIONS[action]);`.
4. The complexity limit is `eslint.config.mjs` `'sonarjs/cognitive-complexity': ['warn', 15],`.

## Existing functionality

1. The option-start and value-store helpers stay as they are: `src/memory/command-args.ts` `function startOption(` and `function storeValue(`.
2. The literal tail reader stays as it is: `src/memory/command-args.ts` `function readLiteralTail(`.
3. The parser tests that pin the behavior: `src/memory/command.test.ts` `describe('parseMemoryCommand literal terminator'`.

## Implementation steps

Each step's build command is `$janissary/scripts/run.mjs check-diff`.

1. In `src/memory/command-args.ts`, remove the `--` entries from the `record` and `search` rows of `OPTIONS`, and add a `LITERAL_TAIL` constant listing `record` and `search`.
2. Add a `Grammar` type holding the allowed option names and a literal-tail flag, and a `Step` type for the helper's result.
3. Extract the loop body into `readToken`, keeping the branch order above, and reduce `readOptions` to the loop, the refusal and stop handling, and the final pending and no-refs check.
4. Have `readForm` build the grammar from `OPTIONS[action]` and whether `LITERAL_TAIL` includes the action.

## User interface

1. None. No visible output changes.

## Tests

No new tests: the change moves code without changing behavior, and `src/memory/command.test.ts` already covers it under 'parseMemoryCommand forms', 'parseMemoryCommand literal terminator', and 'parseMemoryCommand refusals'. Those tests must pass untouched, which ties to Requirement 4.

## Out of scope

- Any change to parse results, the usage text, the primer, or `quotedWords`.
- The command runner, `list` and `open`, the ACP vocabulary, and agent guidance, which are subplans 18 to 21.
- Any spec or help change, because no behavior changes.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and its lint run reports no cognitive-complexity warning for `src/memory/command-args.ts`.
2. Concrete check: read `src/memory/command-args.ts` and confirm `OPTIONS` has no `'--'` entry, `LITERAL_TAIL` names `record` and `search`, the file is under 200 lines, and `parseMemoryCommand('memory record <uuid> -- "--no-verify skips the hooks"')` still returns the record with that content while the same line for `get` returns the usage text. A failure looks like the usage text for the record line.
