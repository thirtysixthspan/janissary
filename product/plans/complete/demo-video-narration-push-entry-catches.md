# Pin narration and push entry failure catches

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 3 requirements and 3 scenarios (p=3.07)

## Goal

`demo-video narration` and `demo-video push` must print the thrown message to stdout and exit non-zero when narration planning or pushing throws, so a caller treating the exit status as success cannot miss that no clips were planned or pushed. `runNarration` in `scripts/demo-video.mjs` already prints the caught message (or `narration failed`) and returns 1 when `planNarration` throws, and `runPush` already does the same (or `push failed`) when its planning call throws and again when `pushDemos` throws. The gap named by the sole pull-request backlog entry is missing discrimination at the entry point: the cases in `scripts/demo-video.test.mjs` cover push success, usage and shared loading errors, and the narration runner cases cover planning success and shared loading errors, all with ffprobe present on the inherited PATH, while unit cases pin the underlying throws (`planNarration` ffprobe abort, `pushDemos` failures) without going through the subcommand catches. Returning 0 or printing nothing from either catch passes every case today. Adding one entry case per catch — narration planning, push planning, and `pushDemos` itself — discriminates the printing and the exit status of each catch, so those wrong versions fail the suite.

## Requirements

1. When `planNarration` throws during `demo-video narration <name>`, the entry point prints the thrown ffprobe message to stdout, prints nothing to stderr, lists no clips, and exits 1. (Backlog entry: "No entry case makes narration planning or pushDemos throw, so the narration and push catch printing and exit status are never discriminated.")
2. When `planNarration` throws during `demo-video push <name>`, the entry point prints the thrown ffprobe message to stdout, prints nothing to stderr, and exits 1, having copied and pushed nothing.
3. When `pushDemos` throws during `demo-video push <name>` because no demo repository can be resolved, the entry point prints the thrown no-repository message to stdout, prints nothing to stderr, and exits 1, having copied and pushed nothing.

## Design decisions

- Make no production change unless a new case fails against the current code: the three catches in `scripts/demo-video.mjs` already print the caught message and return 1, so the entry names missing coverage, not missing behavior.
- Add the three cases to `scripts/demo-video.test.mjs` as entry cases through the runner, because that file already spawns the subcommands against a fixture root with a controlled environment and asserts exact stdout, stderr and exit status; the narration case discriminates the `runNarration` catch, the ffprobe-hide push case discriminates the planning catch in `runPush`, and the no-repository push case discriminates the `pushDemos` catch in `runPush`, each failing if its catch returns 0 or prints nothing.
- Make the ffprobe-hide cases deterministic by pointing PATH at a fixture bin directory holding only a `node` symlink to `process.execPath`: the runner at `scripts/run.mjs` execs `node` by name, so an empty PATH would stop the harness before `demo-video` runs, while a node-only PATH still lets the runner start and leaves `spawnSync('ffprobe', …)` in `planNarration` failing with ENOENT, which `probeWithFfprobe` names and `planNarration` rethrows as `ffprobe could not be run: ffprobe could not be run: spawnSync ffprobe ENOENT`.
- Make the `pushDemos` case throw from repository resolution, reusing the two established entry patterns: a fake ffprobe on PATH as in `runSuccessfulPush` so planning succeeds, and an empty `JANISSARY_DEMOS_REPOSITORY` on a fixture root whose origin gives no default as in the pull no-repository case, with `demos/<name>/script.md` present so the earlier `demos/`-exists check in `pushDemos` passes and resolution is the throw. Assert the exact no-repository message, status 1, empty stderr, and an unchanged fixture tree.
- State the rule explicitly in `product/specs/demo-videos.md`: beside the narration paragraph, that a planning failure prints the thrown message to stdout and exits non-zero listing no clips; and in the pushing section, that a planning failure or an unresolvable demo repository likewise prints the thrown message to stdout, copies and pushes nothing, and exits non-zero. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. Narration planning prints missing blocks with the clips-to-make summary and exits non-zero when clips are to make, and exits zero with `0 clips to make` when every clip is measurable; the representative existing tests are 'prints missing blocks and a summary and exits non-zero on a first run' and 'exits zero with 0 clips to make when every clip is measurable' in `scripts/demo-video/narration.test.mjs`, and they guard against the new ffprobe-hide cases being satisfied by breaking ordinary planning.
2. A successful push prints the pushed file paths, prints `nothing to push` on a rerun, and lands only the in-use waiting clip; the representative existing test is 'prints the pushed file for an in-use clip beside an unused one, then nothing to push on a rerun' in `scripts/demo-video.test.mjs`, and it guards against the new push failure cases disturbing the successful path.
3. The shared demo-loading errors still print the same line and exit 1 for check, narration and push before any planning; the representative existing test is 'prints the same missing script line for check, narration and push' in `scripts/demo-video.test.mjs`, and it guards against the new catches being reached through the loading preamble instead of through planning or `pushDemos`.
4. The pull catch already prints the no-repository refusal to stdout and exits non-zero; the representative existing test is 'prints the no-demo-repository refusal for pull when origin cannot give a default' in `scripts/demo-video.test.mjs`, and it guards against the push case passing by reusing pull behavior rather than the `runPush` catch.

## Assumptions

1. `scripts/demo-video.mjs:110` settles the narration catch, in `"console.log(error instanceof Error ? error.message : 'narration failed');"` returning 1 at `:111`.
2. `scripts/demo-video.mjs:139` settles the push planning catch, in `"console.log(error instanceof Error ? error.message : 'push failed');"` returning 1 at `:140`.
3. `scripts/demo-video.mjs:151` settles the push catch, in `"console.log(error instanceof Error ? error.message : 'push failed');"` returning 1 at `:152`, around the `pushDemos` call at `:143`.
4. `scripts/demo-video/narration.mjs:18` settles the first ffprobe naming, in `"throw new Error(\`ffprobe could not be run: ${result.error.message}\`);"`, and `:76` settles the rethrow, in `"throw new Error(\`ffprobe could not be run: ${detail}\`, { cause: error });"`.
5. `scripts/demo-video/repository.mjs:61` settles the no-repository throw, in `"if (parsed === null) throw new Error(NO_DEFAULT_MESSAGE);"`, reached from `pushDemos` at `:315` after the `demos/` exists check at `:312`.
6. `scripts/run.mjs:32` settles that the runner execs `node` by name, in `"const cmd = isSh ? 'bash' : 'node';"`, so a PATH fixture hiding ffprobe must still contain `node`.

## Existing functionality

1. `scripts/demo-video.mjs:94` `runNarration` and `:123` `runPush` are the single entry paths for the two subcommands; pin their catches in place instead of changing them.
2. `scripts/demo-video/narration.mjs:11` `probeWithFfprobe` and `:60` `planNarration` already throw a named ffprobe error when the probe cannot run; the entry cases reach that throw through a node-only PATH instead of an injected probe.
3. `scripts/demo-video/repository.mjs:309` `pushDemos` and `:51` `resolveRepository` already throw the no-repository message when neither the setting nor the origin gives a demo repository; the entry case reaches that throw through the subcommand.
4. `scripts/demo-video.test.mjs:138` `runSuccessfulPush` already puts a fake ffprobe on PATH for entry pushes, `:410` already spawns an entry pull with an empty `JANISSARY_DEMOS_REPOSITORY`, and `:2` already imports `symlinkSync` and `:41` `treeSnapshot`; reuse all four shapes without a new harness.

## Implementation steps

1. In `scripts/demo-video.test.mjs`, add the three entry cases named in the Tests section: a narration case and a push case with PATH pointed at a fixture bin holding only a `node` symlink, and a push case with a fake ffprobe and an empty repository setting. If a new case fails against the current logic, fix the corresponding catch in `scripts/demo-video.mjs` minimally so it prints the thrown message and returns 1. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add the narration planning-failure sentence beside the narration paragraph and the push planning/resolution-failure sentence in the pushing section. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video.test.mjs`: 'prints the ffprobe message and exits 1 for narration when ffprobe cannot run' — a clean script with one spoken passage and PATH holding only a `node` symlink, so `planNarration` throws and the runner prints exactly `ffprobe could not be run: ffprobe could not be run: spawnSync ffprobe ENOENT` to stdout with empty stderr and status 1 (requirement 1); returning 0 or printing nothing from the `runNarration` catch fails the case.
- `scripts/demo-video.test.mjs`: 'prints the ffprobe message and exits 1 for push when narration planning cannot run ffprobe' — the same node-only PATH over `demo-video push example`, printing exactly the same ffprobe message to stdout with empty stderr and status 1 (requirement 2); returning 0 or printing nothing from the planning catch in `runPush` fails the case.
- `scripts/demo-video.test.mjs`: 'prints the no-repository message and exits 1 for push when no demo repository can be resolved' — a clean script under `demos/example/`, a fake ffprobe succeeding so planning passes, and an empty `JANISSARY_DEMOS_REPOSITORY` on a root with no usable origin, printing exactly the no-repository message to stdout with empty stderr and status 1 and leaving the fixture tree unchanged (requirement 3); returning 0 or printing nothing from the `pushDemos` catch in `runPush` fails the case.
- The preserved-behavior tests named above must keep passing unchanged, in particular the narration missing-block and exits-zero cases, the successful push and rerun case, the shared missing-script parity case, and the pull no-repository case.

## Out of scope

- Changing the catch printing, fallback messages, exit statuses, planning, repository resolution or push transport in `scripts/demo-video.mjs` or its helpers: the current logic already states the promised behavior, and the entry names only the missing discrimination.
- The non-Error fallback lines (`narration failed`, `push failed`): no entry input makes `planNarration` or `pushDemos` throw a non-Error, and both helpers only throw `Error` values.
- Breaking the push origin against a bare remote at the entry point: unit cases already pin that failure through `pushDemos`, and the no-repository case discriminates the same entry catch deterministically without a clone fixture.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry: none remains beside this one, and the drained backlog file keeps its skeleton.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`).
2. Mutation checks: temporarily return 0 from the `runNarration` catch in `scripts/demo-video.mjs`, run `npm --silent run check:diff -- --quiet`, and confirm exactly the new narration ffprobe case fails; restore it. Temporarily return 0 from the planning catch in `runPush` the same way and confirm exactly the new push ffprobe case fails; restore it. Temporarily return 0 from the `pushDemos` catch in `runPush` and confirm exactly the new no-repository push case fails; restore it and confirm the check is green. The change is incomplete if returning 0 from any one catch passes its case.
