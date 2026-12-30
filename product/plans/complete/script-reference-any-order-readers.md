# Answer script reference lookups in any offset order

**Complexity: 4/10** — ~35 added lines, 5 files, 5 requirements, 8 scenarios (p=5.20)

## Goal

Make the shell readers of `missing-script-reference` give the right answer whatever order their offsets come in. They look like plain lookups, but each one keeps a position and only moves forward. An offset behind that position gets the state of a later place in the text, and the rule can then report a path it should skip. Today only comments ask callers to keep the order.

## Requirements

1. The joined-prefix reader returns the same prefix for an offset whether or not a later offset was read first. Entry text: "returns wrong answers when its offsets aren't ascending".
2. The other readers built on the same scanner, for command words, command starts and paths with spaces, do the same. Caller: "the ordering requirement may now live there, or in more than one reader".
3. A reader that starts partway through the text never reads from before its own start.
4. A path joined to a shell value stays unreported when a runner before it on the same line is checked after it. Entry text: "Someone who merges the two readers that look like duplicates".
5. Offsets in text order still read the text once. Caller: "Keep the scans linear".

## Design decisions

- Restart the scan when an offset lies behind the last step, rather than only documenting the order or throwing. A restart gives the right answer, while an error would stop the lint on the few lines where the order matters.
- Put the restart in the two readers that hold a position, the shell scanner and the command reader. The other readers hold only these two, so they need no code of their own.
- Compare the offset with the start of the last step, not with the current index. A step can cover two characters, so an offset inside it is not behind the scan. See assumption 1.
- Let the `code` and `runner` checks in the rule share one reader. They were separate only because of the order, and the runner pass costs one restart.
- Replace the comments that ask for ascending offsets with ones that say any order works and text order reads the text once. Add the same comment to `createJoinedPrefix`.

## Preserved behavior

1. A joined runner's name must not be reported. Pinned by "does not report a name after a relative runner path joined to a shell value" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. Long lines must not slow the lint, so no caller may restart on each offset. Pinned by "reads every name from 8,000 separate commands in an open quote on one line" in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`.
3. Paths and names on one line must be reported in text order. Pinned by "reports missing paths and runner names on one line in text order" in `rule.test.ts`.

## Assumptions

1. A step can move the scan by more than one character: `agent-lint/src/rules/missing-script-reference/shell-parts.ts:130`, `index += 2`.
2. Runner offsets are checked in a second pass, after all the paths: `agent-lint/src/rules/missing-script-reference/rule.ts:128`, `const runnerScripts = names`.

## Existing functionality

1. The forward scan: `agent-lint/src/rules/missing-script-reference/shell-parts.ts:147`, `partAt(offset: number)`. It gains the restart.
2. The command words read on top of it: `agent-lint/src/rules/missing-script-reference/command-position.ts:76`, `createCommandReader`. It clears its words when it restarts.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Restart the two readers.** In `shell-parts.ts`, have the scanner remember where its last step began, say whether an offset lies behind that, and go back to its start when `partAt` gets such an offset. In `command-position.ts`, have `createCommandReader` use the same test to go back and forget its words. Update the comments there, in `joined-prefix.ts` and in `spaced-path.ts`.
2. **Share the reader in the rule.** In `rule.ts`, give the `code` and `runner` checks one joined-prefix reader.

## Tests

All are in `agent-lint/src/rules/missing-script-reference/`:

- `joined-prefix.test.ts`: prefixes read from the last offset to the first, then the last again, in code and in prose (1).
- `shell-parts.test.ts`: offsets on both sides of a two-character step going backward (1), and a scanner that starts partway through the text (3).
- `command-position.test.ts`: the words before an earlier offset, and a runner found after a later operand, alone and in an open quote (2).
- `spaced-path.test.ts`: an earlier path with a space read after a later one (2).
- `rule.test.ts`: a runner in a quoted option value before a joined path on one line reports nothing (4).
- The existing long-line tests in `rule.test.ts` and `runner-names.test.ts` cover requirement 5.

## Out of scope

- Which paths and names the rule reports. The rule already asked in text order, so its findings and `product/specs/agent-lint.md` stay the same.
- Making repeated backward offsets cheap. Each one reads the text again from the reader's start.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Compare each reader's answers for shuffled offsets with those of a fresh reader on generated shell text. Any difference means a restart is missing.
- Count the restarts while the rule reads generated text. More than one for each file and context means a caller in text order goes backward.
