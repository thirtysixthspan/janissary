# Share the demo-loading preamble between the check and narration handlers

**Complexity: 3/10** — ~25 added production lines, 1 file edited, 5 requirements (p=4.63)

## Goal

Remove the copied demo-loading preamble from `scripts/demo-video.mjs` so the `check` and `narration` handlers share one implementation of demo-name validation, script reading and parser-problem reporting. The reported preamble lines, exit codes and everything each handler does after loading stay exactly as they are; only the duplication goes, so a future change to a name rule, a read-problem phrase or the passageless line cannot leave the two subcommands disagreeing about the same broken demo.

## Requirements

1. An invalid demo name is reported identically by both handlers: `<name>: unknown demo` on stdout, a non-zero exit, no script read and, for `narration`, no clips listed. (Entry: "name validation … now live in two places")
2. An unreadable or missing script is reported identically by both handlers: `demos/<name>/script.md: <problem>` on stdout, a non-zero exit and, for `narration`, no clips listed. (Entry: "script reading … now live in two places")
3. Parser problems are formatted identically by both handlers as `script.md:<line>: <problem>`, with `script.md:1: no spoken passage` appended when the parsed script has no passages; for `narration` those lines are the whole output, while for `check` they keep their existing position ahead of the link and executable problems, deduplicated as today. (Entry: "parser-problem handling now live in two places in the entry point")
4. When the shared preamble passes, each handler keeps its current behaviour unchanged: `check` still reports file problems or prints `<name>: ok`, and `narration` still prints its to-make blocks and summary from `planNarration` and exits 0 only when nothing is to make.
5. The preamble exists in exactly one place in the entry point: there is one demo-name check, one `demos/<name>/script.md` read and one parser-problem formatting sequence, shared by both handlers, so the next named-demo subcommand reuses it instead of copying it a third time.

## Design decisions

- Extract one `loadParsedDemo(name)` helper in `scripts/demo-video.mjs`, the file both handlers already live in, rather than a new module: the entry point is well under the 200-line limit and the extraction shrinks it, so a new file would only scatter a ~20-line helper away from its two callers.
- The helper owns the invalid-name and read-problem outcomes: it prints `unknown demo` or the `demos/<name>/script.md: <problem>` line itself and returns `null`, so both handlers turn that into exit 1 with no second copy of either string; on success it returns the demo directory, the parsed script and the formatted parser-problem lines, including the passageless line, and prints nothing.
- The usage guard stays per handler, because its text names the subcommand (`usage: demo-video check <name>` versus `usage: demo-video narration <name>`); only the sequence after the name is taken shares the helper.
- `check` spreads the shared parser lines ahead of the file problems exactly as today, preserving order and the existing deduplication, and `narration` prints the shared lines and returns 1 when any exist, before calling `planNarration` as today.
- No output text, exit code, argument handling or file access changes; the helper adds no comments, matching the entry point's existing comment-free style.

## Preserved behavior

1. `check` on an invalid name prints `<name>: unknown demo` and reads no script; the regression that must never occur is the shared helper validating after joining the path. Representative test: 'treats a path-shaped name as an unknown demo' in `scripts/demo-video.test.mjs`.
2. `check` on a missing script prints `demos/<name>/script.md: no such file`; the regression that must never occur is a read problem reaching the parser or the file checks. Representative test: 'reports the missing script when no demos clone exists' in `scripts/demo-video.test.mjs`.
3. `check` orders parser problems, then the passageless line, then link and executable problems, deduplicated; the regression that must never occur is the shared lines being merged after the file problems or printed twice. Representative tests: 'prints parser link and executable problems in pinned order' and 'reports a passageless script alongside link and executable problems' in `scripts/demo-video.test.mjs`.
4. `narration` on an invalid name, a missing script, parser problems or a passageless script prints only the preamble lines, lists no clips and exits 1; the regression that must never occur is narration reaching `planNarration` on a script the preamble has already rejected. Representative tests: 'treats a path-shaped name as unknown and lists no clips', 'names the missing script and lists no clips', 'prints parser problems in the script.md shape and lists no clips' and 'rejects a script with no spoken passage and lists no clips' in `scripts/demo-video/narration.test.mjs`.
5. `check` on a clean script prints exactly `<name>: ok` and `narration` on measurable clips exits 0; the regression that must never occur is the helper printing its parser lines unconditionally or swallowing the parsed script. Representative tests: 'prints exactly the ok line for a clean script' in `scripts/demo-video.test.mjs` and 'exits zero with 0 clips to make when every clip is measurable' in `scripts/demo-video/narration.test.mjs`.

## Assumptions

1. One name rule already serves both copies: `scripts/demo-video.mjs:10` `const DEMO_NAME = /^[a-z0-9-]+$/;`.
2. Script reading already returns a problem-or-text result both copies branch on identically: `scripts/demo-video.mjs:12` `function readScript(scriptPath)`.
3. The parser result both copies format is the one `parseScript` returns: `scripts/demo-video/script.mjs:238` `export function parseScript(text)`, whose `problems` and `passages` fields the two copies read.

## Existing functionality

1. `scripts/demo-video.mjs:12` `readScript` is the shared read-behind-the-preamble step: the helper reuses it unchanged, including its non-regular-file handling, so no new file reading is introduced.
2. `scripts/demo-video.mjs:49` `checkFiles` is where the handlers diverge after parsing, so the helper returns the parsed script and problem lines and leaves `checkFiles` and `planNarration` where they are.
3. `scripts/demo-video/script.mjs:238` `parseScript` already returns sorted `problems` and the `passages` the passageless line depends on, so the helper needs no parser change.

## Implementation steps

1. In `scripts/demo-video.mjs`, add `loadParsedDemo(name)` implementing the invalid-name branch, the `demos/<name>/script.md` read branch and the parser-problem formatting (including `script.md:1: no spoken passage` when there are no passages) exactly once, returning `null` after printing a name or read failure and otherwise `{ demoDirectory, parsed, problemLines }`; rewire `runCheck` to spread `problemLines` ahead of the `checkFiles` problems as today and `runNarration` to print `problemLines` and return 1 when non-empty before `planNarration`, deleting both copied preambles and leaving each usage guard in its handler. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video.test.mjs`, add runner cases that run both `check` and `narration` on the same fixture and assert, for each, the exact literal stdout, empty stderr and status 1: a path-shaped invalid name, a missing script, a parser problem and a passageless script, so one handler drifting from the other fails a case. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add one paragraph under the checking section recording that `narration` applies the same invalid-name, unreadable-script, parser-problem and passageless reporting, listing no clips and exiting non-zero, before planning clips; no other spec text changes, and no `help/` page describes `demo-video`, so no help update follows. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video.test.mjs` (new shared-preamble cases through the runner): check and narration on a path-shaped name each print `<name>: unknown demo` (requirement 1); on a missing script each print `demos/example/script.md: no such file` (requirement 2); on a script with an unmarked line under a passage each print `script.md:2: unmarked line directly under a passage` (requirement 3); on a passageless script each print `script.md:1: no spoken passage` (requirement 3). Each case asserts the literal lines for both subcommands, inner fault detection requirement 5 guards: a helper used by only one handler, or a reintroduced copy in one, fails the other handler's assertion.
- Preserved behavior is pinned by the existing cases named in Preserved behavior: the check-handler name, missing-script, ordering and ok cases in `scripts/demo-video.test.mjs`, and the narration-handler unknown-name, missing-script, parser-problem, passageless and measurable cases in `scripts/demo-video/narration.test.mjs`, all of which must keep passing unchanged (requirements 3, 4).

## Out of scope

- The other recorded entries on this branch: a clip with both Voice and Model overrides set, and a narration case with an extra argument.
- Any change to demo-name rules, read-problem wording, parser messages, usage lines or exit codes, and any new subcommand.
- Documenting `narration` beyond the one shared-preamble paragraph, and any change under `help/` or the user and developer documentation trees.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. In a scratch directory, run `./scripts/run.mjs demo-video check ../secret` and `./scripts/run.mjs demo-video narration ../secret`: expect `../secret: unknown demo` from both and a non-zero exit from both. Repeat with `example` and no `demos/example/script.md` (expect `demos/example/script.md: no such file` from both), with a script whose second line is an unmarked line under a passage (expect `script.md:2: unmarked line directly under a passage` from both) and with a passageless script (expect `script.md:1: no spoken passage` from both). The change is incomplete if any pair of outputs differs, if `narration` lists a clip for a rejected script, or if `check` stops printing its file problems after the parser lines.
