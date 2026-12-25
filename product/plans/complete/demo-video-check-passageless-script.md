# Reject a demo script with no spoken passage in demo-video check

**Complexity: 2/10** — ~3 added lines in 1 file, 5 requirements, 7 scenarios (p=4.21)

## Goal

The pull-request backlog entry reads "The check command reports ok for an empty script, a script with only holds or direction, or a script whose passages flatten to nothing." `demo-video check` should fail with one plain problem line naming `script.md` when a readable script yields no passage with spoken text, instead of printing `<name>: ok` and letting the failure surface later as an empty narration or a build with nothing to say.

## Requirements

1. An empty script prints exactly `script.md:1: no spoken passage` to stdout, prints nothing to stderr, and exits non-zero.
2. A script with only holds, or only direction, and no passage, prints exactly `script.md:1: no spoken passage` to stdout, prints nothing to stderr, and exits non-zero.
3. A script whose quote runs flatten to nothing — blank quote lines, emphasis-only quote lines, or quote runs holding only holds — prints exactly `script.md:1: no spoken passage` to stdout, prints nothing to stderr, and exits non-zero.
4. The passageless problem does not suppress any other problem: parser problems still print first, then the passageless line, then link problems, then executable problems, each on stdout with a non-zero exit.
5. Every other `check` outcome is unchanged: a script with at least one passage that has spoken text still prints exactly `<name>: ok` and exits zero when otherwise clean, and parser, link, and executable problem lines, order, and exit code are unchanged for scripts with passages.

## Design decisions

- The entry point keeps owning printing and exit codes, and the parser stays a pure description of the script. `runCheck` adds the passageless line when the parsed passages list is empty, so parser fragment results used by its own tests (links, holds, and problems on inputs with no passage) keep their contract. (Assumptions 1 and 2)
- The condition is zero passages, not zero quote runs and not zero clips checked separately: the parser only returns a passage when a run produced at least one clip with text, and drops empty runs to standalone holds, so an empty passages list is exactly the empty, holds-only, direction-only, and flatten-to-nothing shapes. (Assumption 1)
- The line is `script.md:1: no spoken passage`: script problems print as `script.md:<line>: <problem>`, and line 1 is where a passage was expected, including in an empty file. (Assumption 3)
- The passageless line joins the existing problem lines in `scripts/demo-video.mjs` after the parser problems and before the link and executable problems, and goes through the existing de-duplication and non-zero exit, so no other problem is suppressed and nothing is printed twice. (Assumption 2)
- No parser, file-checker, or other subcommand behavior changes; `checkFiles`, the parser, and the unreadable-script lines are untouched.

## Preserved behavior

1. A clean script with a passage still prints exactly `<name>: ok`, exits zero, and leaves the fixture tree unchanged. Pinned by `prints exactly the ok line for a clean script` and `creates nothing on a clean run in the fixture` in `scripts/demo-video.test.mjs`.
2. Parser, link, and executable problems on a script with a passage still print in their pinned order with their pinned lines. Pinned by `prints parser link and executable problems in pinned order` in `scripts/demo-video.test.mjs`.

## Assumptions

1. The parser returns a passage only for a quote run with at least one text clip: `scripts/demo-video/script.mjs:332` `if (clips.length === 0) {` sends empty runs to standalone holds, and `scripts/demo-video/script.mjs:337` `passages.push({ number: passages.length + 1, line: run.firstLine, clips, trailingHold });` is the only passage push.
2. `runCheck` already collects every problem line, de-duplicates them, prints them to stdout, and returns 1 when any exist, printing `<name>: ok` only when the list is empty: `scripts/demo-video.mjs:47` `const lines = [` through `scripts/demo-video.mjs:57` `console.log(\`${name}: ok\`);`.
3. Script problems print as `script.md:<line>: <problem>` in the spec: `product/specs/demo-videos.md:5` states a clean script prints exactly `<name>: ok`, and the existing parser and link lines in `scripts/demo-video.mjs:48` use the `script.md:${problem.line}: ${problem.message}` form.

## Existing functionality

1. `parseScript` in `scripts/demo-video/script.mjs:212` returns `passages` in script order; `runCheck` in `scripts/demo-video.mjs:45` already holds that value as `parsed` and can test its length without any parser change.
2. The problem-line assembly and de-duplication in `scripts/demo-video.mjs:47` is the one place every `check` problem line passes through, so the passageless line reuses its ordering, de-duplication, and exit code.
3. The entry-point tests spawn the real runner from a fixture root through `runDemoVideo` at `scripts/demo-video.test.mjs:12`, so the new cases exercise the shipped command end to end.

## Implementation steps

1. In `scripts/demo-video.mjs`, add the passageless line to the `lines` assembled in `runCheck` when `parsed.passages` is empty, after the parser problem lines and before the link problem lines, with the exact text `script.md:1: no spoken passage`; leave the de-duplication, printing, and exit code as they are. Build command: `npm --silent run check:diff -- --quiet`.
2. Add the tests below to `scripts/demo-video.test.mjs`. Build command: `npm --silent run check:diff -- --quiet`.
3. Update `product/specs/demo-videos.md` to record that a readable script with no spoken passage prints `script.md:1: no spoken passage` to stdout and exits non-zero, including when other problems are also reported. Build command: `npm --silent run check:diff -- --quiet`.

## UI design

1. Command output only, on the passageless paths: `check` prints `script.md:1: no spoken passage` to stdout and exits non-zero, with nothing on stderr. When other problems exist they still print after the parser problems and before the link and executable problems. The clean `<name>: ok` line and every other problem line are unchanged.

## Tests

In `scripts/demo-video.test.mjs`, through the runner from a fixture root:

1. Requirement 1: `demos/example/script.md` is empty; expect a non-zero exit, stdout exactly `script.md:1: no spoken passage`, and empty stderr. The old code prints `example: ok` and exits 0.
2. Requirement 2, holds only: the script holds only standalone `[hold 1s]` lines; expect the same single line and non-zero exit.
3. Requirement 2, direction only: the script holds a heading and direction prose and no quote lines; expect the same single line and non-zero exit.
4. Requirement 3: the script holds only blank, emphasis-only, and hold-only quote lines; expect the same single line and non-zero exit, with no parser problem lines.
5. Requirement 4: a direction-only script also links a missing file and sits beside an executable file; expect stdout exactly the passageless line, then the link problem line, then the executable problem line, with a non-zero exit.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including link destinations with parentheses, fence closing rules, the byte-order mark, and the remaining test-coverage entries.
- Any change to what the parser returns for a passageless input, including its standalone holds, links, and problems; only `check` rejects it.
- Judging whether a script with passages has enough spoken text; one passage with text is enough, as today.
- Any change under `documentation/`; a help update only if `help/` already describes this command's output, which it does not.

## Verification

1. `npm --silent run check:diff -- --quiet` passes.
2. Manual: in a scratch root, make `demos/example/script.md` empty and run the local runner's `demo-video check example`; expect exactly `script.md:1: no spoken passage` on stdout, nothing on stderr, and a non-zero exit. Repeat with a holds-only script and with a clean script containing a passage, which prints `example: ok`. Printing `example: ok` for a passageless script is the failure.
