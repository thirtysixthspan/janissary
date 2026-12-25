# Record a demo whose name starts with a hyphen

**Complexity: 1/10** — ~7 added production lines in 1 file, 4 requirements and 8 scenarios (p=4.27)

## Goal

`demo-video record` must accept a demo name that starts with a hyphen, exactly as `check`, `narration` and `push` already do, instead of printing its usage line for every such name. The recorded pull-request backlog entry states: "A demo whose name starts with a hyphen can be checked, narrated and pushed but never recorded, because the record argument parser treats every leading-dash token as an unknown option." The same demo loads under the other subcommands because they pass their single argument straight to the shared loader, whose name rule accepts a leading hyphen; only `runRecord` rejects the token before loading. Fixing the record parser alone makes the four named subcommands agree on which names exist, and adding `--` handling gives an unambiguous spelling for a name that looks like an option.

## Requirements

1. A bare leading-hyphen name is the demo name: `demo-video record -abc --url <address>` (and likewise with `--log`) reaches the shared demo loading instead of the usage line, so a missing script prints `demos/-abc/script.md: no such file`, a parser problem prints its `script.md:<line>: <problem>` line, and a name the shared rule rejects, such as `-abc_def`, prints `-abc_def: unknown demo`, each to stdout with empty stderr and a non-zero exit. (Backlog entry evidence: `runRecord` in `scripts/demo-video.mjs` "sends any token starting with `-` that is not `--log` or `--url` to the usage error, so a name such as `-abc` never reaches `loadParsedDemo`".)
2. A clean demo whose name starts with a hyphen proceeds past loading to narration planning: with a readable script and no usable `ffprobe`, `record -abc --url <address>` prints the thrown `ffprobe` message to stdout, prints nothing to stderr, writes no take and exits non-zero, exactly as the same script under a plain name does today.
3. A `--` token before the demo name makes the next token the demo name, even when it starts with a hyphen or is spelled `--log` or `--url`; the `--` itself is not the name, and option parsing resumes after that name, so `record -- -abc --url <address>` and `record -- --url --log <server log>` both reach shared loading for the named demo.
4. The existing record boundaries are unchanged for every name, hyphen-led or not: no demo name, a missing flag value, an extra argument after the name, and an unknown option after the name print the usage line to stderr with empty stdout and a non-zero exit; neither address form or both forms prints exactly `record needs exactly one of --log <server log> or --url <address>` to stdout and exits non-zero before loading or any session.

## Design decisions

- In `runRecord` in `scripts/demo-video.mjs`, drop the `argument.startsWith('-')` rejection so the first token that is not `--log` or `--url` becomes the demo name whatever its first character; a later token that is not `--log` or `--url` still prints usage because the name is already set. This mirrors `check`, `narration` and `push`, which hand `args[0]` to `loadParsedDemo` with no leading-dash check, so `-abc` names the same demo in all four subcommands with no new spelling required.
- Handle `--` in the same loop: while the demo name is still unset, a `--` token sets a one-token flag that forces the next token to be the demo name even if it is spelled `--log` or `--url`, and parsing then resumes normally, so address options may still follow the name. A `--` after the name is set is not special and falls into the already-named usage branch. This covers the backlog evidence that "there is no `--` separator handling either" without making the separator mandatory for hyphen-led names.
- Keep `DEMO_NAME`, `loadParsedDemo`, the exactly-one-address-form check, its order before loading, and every message, stream and exit code exactly as they are; the recorder and the other handlers are not touched, so a leading-hyphen name the shared rule rejects still prints `<name>: unknown demo` to stdout rather than usage on stderr.
- Cover the behaviour in the existing `demo-video record through the runner` describe in `scripts/demo-video.test.mjs`, spawning the real runner through `runDemoVideo` and `runDemoVideoWithEnv` so the argument parser itself is the code under test, reusing `writeFixture` and `nodeOnlyBin` the way the neighbouring record cases do.
- State the hyphen-led name and `--` rules in the Recording a take section of `product/specs/demo-videos.md`. No help page describes `demo-video`, so no help page changes, and neither documentation tree under `documentation/` is edited.

## Preserved behavior

1. With only `--url <address>` and no demo name, `record` still prints the usage line to stderr and nothing to stdout; the representative existing test is 'reports the record usage line for a missing name, a missing flag value, an extra argument and an unknown option' in `scripts/demo-video.test.mjs`, and it guards against the parser treating `--url` in the name position as a demo name.
2. An unknown option or an extra argument after the demo name, and a flag with its value missing, still print the usage line to stderr; the same representative existing test pins those cases, and they guard against removing the already-named guard along with the leading-dash rejection.
3. With neither address form or both, `record` still prints exactly the one-address-form line to stdout and writes no take; the representative existing test is 'refuses neither address form and both address forms with one problem line and no take' in `scripts/demo-video.test.mjs`, and it guards against a hyphen-led name bypassing the address-form check.
4. Shared loading for a plain name still prints `<name>: unknown demo`, the missing-script line and parser problems before any session, and planning still prints the thrown `ffprobe` message; the representative existing tests are 'applies the shared demo loading refusals before any session' and 'prints the ffprobe message and exits 1 when ffprobe cannot run' in `scripts/demo-video.test.mjs`, and they guard against reordering loading behind the recorder or changing its messages.
5. A name with an internal hyphen still checks clean; the representative existing test is 'accepts a demo name with a hyphen' in `scripts/demo-video.test.mjs`, and it guards against changing the shared name rule instead of the record parser.

## Assumptions

1. `scripts/demo-video.mjs:11` settles that a leading hyphen is a valid demo name, in `"const DEMO_NAME = /^[a-z0-9-]+$/;"`, so `-abc` must be loadable rather than rejected by the name rule.
2. `scripts/demo-video.mjs:177` settles the fault, in `"} else if (argument.startsWith('-') || name !== undefined) {"`, which sends every leading-dash token that is not `--log` or `--url` to the usage error before `loadParsedDemo` is reached.
3. `scripts/demo-video.mjs:168` settles that `--log` and `--url` are consumed as flags with the following token as value, in `"if (argument === '--log' || argument === '--url') {"`, so only a forced token after `--` can be named `--log` or `--url`.
4. `scripts/demo-video.mjs:188` settles that the exactly-one check runs before loading, in `"if ((logPath === undefined) === (urlAddress === undefined)) {"`, and line 192 then calls `"const loaded = loadParsedDemo(name);"`, so a hyphen-led name with no address form already reaches the one-line refusal once it is parsed as the name.
5. `scripts/demo-video.mjs:55`, `:100` and `:129` settle that `check`, `narration` and `push` pass `args[0]` straight to `loadParsedDemo`, in `"const name = args[0];"`, which is why the same demo loads under those subcommands today.

## Existing functionality

1. `scripts/demo-video.mjs:32` `loadParsedDemo` is the shared name validation, script read and parser-problem formatting for every named subcommand; reuse it unchanged for hyphen-led names instead of adding a record-only path.
2. `scripts/demo-video.mjs:161` `runRecord` already owns the flag loop, the usage line and the exactly-one check; extend only its token classification.
3. `scripts/demo-video.mjs:207` the single `recordTake` call after loading and planning already records a loaded demo; no recorder change is needed for a hyphen-led directory name, which is an ordinary path segment.
4. `scripts/demo-video.test.mjs:18` `runDemoVideo` spawns the real runner with the given arguments against a fresh fixture root; the new record cases reuse it and `nodeOnlyBin` at line 26 for the planning-failure case.

## Implementation steps

1. In `runRecord` in `scripts/demo-video.mjs`, classify tokens as follows: a token forced by a preceding `--` is the demo name; a `--` while the name is unset marks the next token as forced; `--log` and `--url` keep consuming the next token as their value and still print usage when it is missing; any other token is the demo name when the name is unset, regardless of a leading hyphen, and prints the usage line when the name is already set. Leave the no-name usage return, the exactly-one check and everything after loading unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video.test.mjs`, add the record cases named in the Tests section to the record describe, reusing `writeFixture`, `runDemoVideo` and `runDemoVideoWithEnv` with `nodeOnlyBin`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, state in the Recording a take section that a name starting with a hyphen is taken as the demo name for `record` as for the other subcommands, that `--` before the name forces the next token to be the name, and that the usage line covers an unknown option after the name. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Command form.** `demo-video record -abc --url <address>`, `demo-video record -- -abc --url <address>` and `demo-video record -- --url --log <server log>` become accepted spellings of the existing two address forms; no flag, output line or exit code changes for any spelling that already works, and the usage and exactly-one lines keep their exact text and streams.

## Tests

- `scripts/demo-video.test.mjs`: 'applies the shared demo loading refusals to a name starting with a hyphen' — `record -abc --url <address>` with no fixture script prints `demos/-abc/script.md: no such file` to stdout with empty stderr and status 1; after writing that script with an unmarked line under its passage the same call prints `script.md:2: unmarked line directly under a passage`; and `record -abc_def --url <address>` prints `-abc_def: unknown demo` (requirement 1). The old parser prints the usage line to stderr for all three and fails each assertion.
- `scripts/demo-video.test.mjs`: 'plans narration clips for a clean demo whose name starts with a hyphen' — with a one-passage `demos/-abc/script.md` and a node-only `PATH`, the runner prints exactly the `ffprobe could not be run` message to stdout with empty stderr and status 1 and writes no `temp/demos/-abc/take.json` (requirement 2).
- `scripts/demo-video.test.mjs`: 'keeps the address-form and extra-argument boundaries for a name starting with a hyphen' — `record -abc` prints exactly `record needs exactly one of --log <server log> or --url <address>` to stdout, and `record -abc extra --url <address>` prints the usage line to stderr with empty stdout, both status 1 (requirement 4).
- `scripts/demo-video.test.mjs`: 'takes the token after -- as the record demo name' — `record -- -abc --url <address>` with no fixture script prints `demos/-abc/script.md: no such file`, and with a parser-problem script under `demos/--url/`, `record -- --url --log server.log` prints the parser-problem line, each to stdout with empty stderr and status 1 (requirement 3). Taking `--` itself as the name, or parsing the forced `--url` as the flag, fails both.
- The preserved-behavior tests named above must keep passing unchanged, in particular the record usage, address-form, shared-loading and `ffprobe` cases for a plain name and the internal-hyphen `check` case.

## Out of scope

- Entry-level success output and take-path suffix discrimination for `record`, and every other recorded pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.
- Changing `DEMO_NAME` to forbid or specially allow leading hyphens, the recorder, the timeline, or the `check`, `narration` and `push` handlers.
- Help pages and the user and developer documentation trees: no help page describes `demo-video`, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`).
2. Mutation check: temporarily restore the `argument.startsWith('-')` rejection in `runRecord`, run `npm --silent run check:diff -- --quiet`, and confirm the new hyphen-led loading, planning, address-form and separator cases fail with the usage line on stderr while the plain-name cases still pass; then temporarily remove only the `--` forcing and rerun, confirming exactly the separator case fails (`--` taken as the name, and the forced `--url` consumed as the flag); restore the planned parser and confirm the check is green. The change is incomplete if `record -abc --url <address>` prints usage instead of reaching shared loading.
3. In a scratch directory with no `demos/-abc/script.md`, run `./scripts/run.mjs demo-video record -abc --url http://127.0.0.1:59400/` and `./scripts/run.mjs demo-video record -- -abc --url http://127.0.0.1:59400/`: expect `demos/-abc/script.md: no such file` on stdout and a non-zero exit from both, with nothing on stderr. The change is incomplete if either prints the usage line.
