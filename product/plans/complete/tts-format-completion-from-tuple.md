# Complete the tts --format value from the shared format tuple

**Complexity: 2/10** — ~2 added lines in 1 file, 3 requirements, 2 test scenarios (p=3.50)

## Goal

The `tts` completer keeps its own `['wav', 'mp3']` list for the `--format` value, while the parser and the remote tts operation both read `TTS_FORMATS`, which its module documents as the single list. If a format is added or removed, Tab would keep offering the old set while the parser accepts the new one, and the completion test would still pass because it pins the literal values. This fix removes the second list so completion follows the tuple, and makes the test pin the coupling.

## Requirements

1. After `--format`, Tab offers exactly the formats in the shared tts format tuple, sorted the way every other completion sorts. From the backlog entry: "completing the `--format` value from the shared tts format tuple."
2. A unique prefix after `--format` still completes to the full format and a trailing space, so `tts text Hi --format m` becomes `tts text Hi --format mp3 `. From the entry's proposal: "keep the `--format m` to `--format mp3 ` assertion."
3. The completion test derives its expected `--format` candidates from the tuple rather than literal values, so a tuple change and a stale completer can't both pass. From the entry: "so the test pins the coupling rather than the literal values."

## Design decisions

- Delete the module constant `FORMAT_VALUES` from `src/completion/tts.ts` and pass `TTS_FORMATS` straight to `completeWord`, importing it directly from `src/tts/format.ts` with a `.js` specifier and no barrel, per the imports guideline. `completeWord` already takes `readonly string[]` (Assumption 2), so no cast or copy is needed.
- Leave `FORMAT_VALUES` in `src/completion/web.ts` alone; it is the web fetch format list, unrelated to tts.
- Keep `src/completion/tts.test.ts` structured as it is (subplan 15 adds a case there later) and change only the body of the "completes the format values" case.
- Reword the `--format` clause in the tab-completion spec to say the candidates are the formats `tts` can write, still naming `wav` and `mp3`, so the spec states the coupling.

## Preserved behavior

1. Every other tts completion, including subcommands, flags, provider names, paths, and the uncompleted values, keeps working exactly as now. A regression would be a changed candidate list anywhere outside `--format`. The pinning test is `completeTtsCommand > offers every flag after the text or the path` in `src/completion/tts.test.ts`.
2. `--format` keeps offering `mp3` and `wav` today. A regression would be a different or reordered candidate set. The pinning test is `tts provider contract > lists the provider-neutral formats wav then mp3` in `src/tts/providers/contract.test.ts`, which pins the tuple to `['wav', 'mp3']`, together with the rewritten "completes the format values" case.
3. The command-bar chain still routes `tts` lines to the tts completer. A regression would be `tts` falling through to filesystem completion. The pinning tests are the `completeCommandLine — tts command` cases in `src/completion/index.test.ts`.

## Assumptions

1. `src/tts/format.ts:4` defines `export const TTS_FORMATS = ['wav', 'mp3'] as const;`.
2. `src/completion/helpers.ts` declares `completeWord` with `candidates: readonly string[]` and sorts matches with `localeCompare`.
3. `src/completion/tts.ts:11` has `const FORMAT_VALUES = ['wav', 'mp3'];`, used only at `if (previous === '--format') return completeWord(cursor, FORMAT_VALUES);`.

## Existing functionality

1. `TTS_FORMATS` in `src/tts/format.ts:4` is already read by `parseTts` in `src/tts/command.ts:42` and by the remote validator in `src/remote/filesystem/tts-operation.ts:40`; the completer reuses it.
2. `completeWord` in `src/completion/helpers.ts` does the matching, sorting, and suffixing unchanged.

## Implementation steps

1. In `src/completion/tts.ts`, remove `FORMAT_VALUES`, import `TTS_FORMATS` from `../tts/format.js`, and pass it to `completeWord` in `completeTtsArgument`. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/completion/tts.test.ts`, import `TTS_FORMATS` from `../tts/format.js` and make the "completes the format values" case expect `TTS_FORMATS` sorted with `localeCompare`, keeping the `--format m` assertion. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update the `--format` clause in `product/specs/tab-completion.md`. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/completion/tts.test.ts`, "completes the format values": the candidates after `tts text Hi --format ` equal the tuple sorted by `localeCompare` (Requirements 1 and 3), and `tts text Hi --format m` completes to `tts text Hi --format mp3 ` (Requirement 2).

## Out of scope

- `FORMAT_VALUES` in `src/completion/web.ts`, the web fetch format list.
- Moving `completeUnusedFlag` and `completePathArgument` into shared helpers, which is the next backlog entry.
- Any change to `help/` or to user and developer documentation; completion behavior is unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm by reading that `src/completion/tts.ts` no longer contains a format literal and that `git grep -n "'wav', 'mp3'" -- src/completion` finds nothing. In a running app, typing `tts text Hi --format ` and pressing Tab should list `mp3` and `wav`; any other list means the change broke completion.
