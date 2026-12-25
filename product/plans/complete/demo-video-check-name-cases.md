# Pin the demo name rule at its digit, hyphen, length, underscore, dot, and empty boundaries

**Complexity: 2/10** — 0 added production lines, 0 production files edited, 6 requirements and 6 scenarios (p=3.67)

## Goal

Close the demo-name coverage gap in `scripts/demo-video.test.mjs`: the `check` subcommand's name pattern accepts a one-character name and names containing digits or hyphens, and rejects names whose only flaw is an underscore, a dot, or emptiness, but no existing case discriminates those outcomes, so a pattern narrowed to letters only (or to two or more characters) passes the whole suite while wrongly reporting real demos such as `getting-started` or `demo2` as unknown.

## Requirements

1. A valid demo name containing a digit is accepted: a clean script under `demos/demo2/script.md` prints exactly `demo2: ok` to stdout and exits zero, with nothing on stderr.
2. A valid demo name containing a hyphen is accepted: a clean script under `demos/getting-started/script.md` prints exactly `getting-started: ok` to stdout and exits zero, with nothing on stderr.
3. A one-character valid demo name is accepted: a clean script under `demos/a/script.md` prints exactly `a: ok` to stdout and exits zero, with nothing on stderr.
4. An invalid demo name whose only flaw is an underscore is rejected as an unknown demo: `demo_one` prints exactly `demo_one: unknown demo` to stdout and exits non-zero.
5. An invalid demo name whose only flaw is a dot is rejected as an unknown demo: `demo.one` prints exactly `demo.one: unknown demo` to stdout and exits non-zero.
6. An empty demo name is rejected as an unknown demo: the empty string prints exactly `: unknown demo` to stdout and exits non-zero.

## Design decisions

- Add the six cases to the existing name-validation cluster in `scripts/demo-video.test.mjs`, after the uppercase-name case, in the neighboring style: spawn the runner through `runDemoVideo`, assert the exact stdout line, the exit status, and (for the accepted names) that stderr is empty.
- Give each boundary its own case rather than combining a digit and a hyphen in one name, so a pattern missing digits fails the digit case alone and a pattern missing hyphens fails the hyphen case alone.
- Use names whose only distinguishing feature is the boundary under test: `demo_one` and `demo.one` are otherwise lowercase letters, so rejecting them can only come from the underscore and dot rules, and the empty name isolates the one-or-more rule.
- Use the minimal clean script already proven in the byte-order-mark case (a single spoken passage line) for the accepted names, so an `ok` result cannot depend on Setup content, links, or files.
- Record the name rule in `product/specs/demo-videos.md`, since the spec's checking section does not currently state which names are valid; no production code changes.

## Preserved behavior

1. A clean script for the ordinary valid name `example` still prints exactly `example: ok` to stdout and exits zero, with nothing on stderr; the regression guarded against is the new cases disturbing the existing clean path. Representative existing test: `prints exactly the ok line for a clean script` in `scripts/demo-video.test.mjs`.
2. A path-shaped name still prints `<name>: unknown demo` to stdout and exits non-zero without reading outside the fixture; the regression guarded against is loosening the name pattern while adding the new cases. Representative existing test: `treats a path-shaped name as an unknown demo` in `scripts/demo-video.test.mjs`.
3. An uppercase name still prints `<name>: unknown demo` to stdout and exits non-zero; the regression guarded against is accepting uppercase while widening digit and hyphen coverage. Representative existing test: `treats an uppercase name as an unknown demo` in `scripts/demo-video.test.mjs`.
4. A valid name with no script still reports the missing script; the regression guarded against is the new valid-name cases masking the missing-script path. Representative existing test: `reports the missing script when no demos clone exists` in `scripts/demo-video.test.mjs`.

## Assumptions

1. The accepted name pattern is exactly one or more lowercase letters, digits, or hyphens: `scripts/demo-video.mjs:7` "`const DEMO_NAME = /^[a-z0-9-]+$/;`".
2. A name failing the pattern prints `<name>: unknown demo` to stdout and exits 1 before any path is joined or script is read: `scripts/demo-video.mjs:34` "`if (!DEMO_NAME.test(name))`" and `scripts/demo-video.mjs:35` "`console.log(\`${name}: unknown demo\`);`".
3. The entry-point tests spawn the shipped runner with the fixture root as the working directory and pass arguments through unchanged, including an empty argument: `scripts/demo-video.test.mjs:12` "`function runDemoVideo(...args)`" and `scripts/demo-video.test.mjs:13` "`spawnSync(process.execPath, [runner, 'demo-video', ...args], { cwd: root, encoding: 'utf8', timeout: 5000 })`".

## Existing functionality

1. `writeFixture` creates a fixture file (and its parent directories) under the per-test root: `scripts/demo-video.test.mjs:16` "`function writeFixture(relative, content, mode)`", which is how the new accepted-name scripts are placed under `demos/<name>/script.md`.
2. A passage-only script is already a clean script in this suite: `scripts/demo-video.test.mjs:83` "`writeFixture('demos/example/script.md', '\\u{FEFF}> Spoken words.\\n');`" expects `example: ok`, so the same one-line script shape serves the new accepted names.
3. The invalid-name cases already pin the exact unknown-demo line and non-zero status: `scripts/demo-video.test.mjs:161` "`it('treats a path-shaped name as an unknown demo', () => {`" and `scripts/demo-video.test.mjs:168` "`it('treats an uppercase name as an unknown demo', () => {`".
4. The checking spec section is where the name rule belongs: `product/specs/demo-videos.md:3` "`### Checking a demo script`".

## Implementation steps

1. Add six cases to `scripts/demo-video.test.mjs` in the name-validation cluster after the uppercase-name case: accepted digit (`demo2`), hyphen (`getting-started`), and one-character (`a`) names, each writing the passage-only clean script under its own `demos/<name>/script.md` and expecting `<name>: ok` with exit zero and empty stderr; rejected underscore (`demo_one`), dot (`demo.one`), and empty names, each expecting `<name>: unknown demo` (a bare `: unknown demo` for the empty name) with a non-zero exit. No production file changes. Build command: `$janissary/scripts/run.mjs check-diff`.
2. State the name rule in the checking section of `product/specs/demo-videos.md`: one or more lowercase letters, digits, or hyphens and nothing else, with any other name (including an empty name or one containing an underscore or a dot) printing `<name>: unknown demo` to stdout and exiting non-zero without reading a script. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video.test.mjs`: `accepts a demo name with a digit` (requirement 1), `accepts a demo name with a hyphen` (requirement 2), and `accepts a one-character demo name` (requirement 3) each reject a wrong implementation that narrows the pattern to letters only or to a minimum length, because the expected `<name>: ok` line and zero status come from the pattern in Assumption 1, not from the fixture content. `treats an underscored name as an unknown demo` (requirement 4), `treats a dotted name as an unknown demo` (requirement 5), and `treats an empty name as an unknown demo` (requirement 6) reject implementations that admit underscores, dots, or empty names, each asserting the exact unknown-demo line and a non-zero status. The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Any change to `DEMO_NAME` or other production code in `scripts/demo-video.mjs`; the pattern already matches the required rule.
- Name cases for other flaws already covered (uppercase, path-shaped) or not promised by the pattern's boundaries, such as a name that is a single hyphen or digit.
- Help pages: `demo-video` is a shipped script subcommand with no entry in `help/`, so no help page describes it.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Manual check: the new cases spawn the real runner from a fixture root, so run the suite result for `scripts/demo-video.test.mjs` and confirm the six new cases pass by name; then confirm by inspection that each accepted name (`demo2`, `getting-started`, `a`) would print `<name>: unknown demo` instead of `<name>: ok` under a letters-only pattern, which is the visible failure this fix exists to catch. The change is incomplete if any new case passes without the runner actually being spawned, or if the digit and hyphen allowances share a single case.
