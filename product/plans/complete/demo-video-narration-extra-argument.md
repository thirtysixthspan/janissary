# Pin narration usage rejection for an extra argument

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 1 requirement and 1 scenario (p=2.32)

## Goal

`demo-video narration <name>` must reject a call with an extra argument after the demo name with the same usage line it prints when the name is missing, instead of silently ignoring the extra word and planning narration for the first name. `runNarration` in `scripts/demo-video.mjs` already rejects any argument count other than one with `usage: demo-video narration <name>` on stderr. The gap named by the pull-request backlog entry is missing discrimination: in `scripts/demo-video/narration.test.mjs` the runner case 'reports the usage line on stderr when the name is missing' covers zero arguments, and every other runner case passes exactly one name, so changing the narration guard to reject only zero arguments passes every case today while a mistyped extra word would be silently ignored. Adding one runner case that passes two arguments discriminates the too-many-arguments side of the guard, so that wrong version fails the suite.

## Requirements

1. Passing two arguments to `demo-video narration`, a demo name and an extra word, prints exactly `usage: demo-video narration <name>` followed by a newline to stderr, prints nothing to stdout, and exits non-zero (1), listing no clips even when the named demo's script is present and readable. (Backlog entry: "No narration case passes an extra argument, so the too-many-arguments side of the narration usage check is never discriminated.")

## Design decisions

- Make no production change unless the new case fails against the current code: `runNarration` in `scripts/demo-video.mjs` already rejects `args.length !== 1`, so the entry names missing coverage, not missing behavior.
- Add the case to the runner describe in `scripts/demo-video/narration.test.mjs` beside 'reports the usage line on stderr when the name is missing', spawning `demo-video narration` with `example` and `extra` through the existing `runNarration` helper and asserting status 1, empty stdout and the exact stderr line, because a wrong guard that rejects only zero arguments would instead plan clips for `example` and print missing blocks to stdout with empty stderr, failing all three assertions.
- Write a readable two-passage fixture demo before the call, as the `check` extra-argument case in `scripts/demo-video.test.mjs` writes a clean demo first, so the wrong guard would visibly proceed to list clips for a real demo rather than failing earlier on a missing script.
- State the rule in `product/specs/demo-videos.md` beside the existing narration paragraph: with no name or with an extra argument, `narration` prints the usage line to stderr, prints nothing to stdout, and exits non-zero. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. With no argument, `narration` still prints the usage line on stderr and nothing to stdout; the representative existing test is 'reports the usage line on stderr when the name is missing' in `scripts/demo-video/narration.test.mjs`, and it guards against the new case being satisfied by a guard that rejects everything.
2. With exactly one valid demo name, `narration` still plans and prints clips; the representative existing test is 'prints missing blocks and a summary and exits non-zero on a first run' in `scripts/demo-video/narration.test.mjs`, and it guards against the new case being satisfied by a guard that rejects the correct one-argument call too.
3. The separate `check` handler's extra-argument rejection is unchanged; the representative existing test is 'reports an extra argument with the usage line on stderr' in `scripts/demo-video.test.mjs`, and it guards against fixing narration by editing the shared dispatch instead of the narration guard.

## Assumptions

1. `scripts/demo-video.mjs:95` settles that the guard rejects any count other than one, in `"if (args.length !== 1) {"`, with the usage line at `:96` in `"console.error('usage: demo-video narration <name>');"`.
2. `scripts/demo-video/narration.test.mjs:384` settles that the existing usage case passes no arguments, in `"const result = runNarration();"`, and asserts the exact stderr line at `:389`.
3. `scripts/demo-video/narration.test.mjs:240` settles that `runNarration` spreads its arguments after the subcommand, in `"[runner, 'demo-video', 'narration', ...args]"`, so passing two arguments needs no new harness.

## Existing functionality

1. `scripts/demo-video.mjs:94` `runNarration` is the single narration guard and handler; pin its two-argument result in place instead of changing it.
2. `scripts/demo-video/narration.test.mjs:240` `runNarration(...args)` spawns the runner with the given arguments against a fresh fixture root from `beforeEach`; the new case reuses it with two arguments.
3. `scripts/demo-video/narration.test.mjs:248` `writeTwoPassageDemo` writes a readable fixture script that the wrong guard would plan clips from; reuse it so the new case fails against that wrong guard for the usage reason, not a missing-script reason.
4. `scripts/demo-video.test.mjs:288` 'reports an extra argument with the usage line on stderr' and `:364` 'reports the pull usage line for an extra argument' are the sibling extra-argument cases for `check` and `pull`; the new narration case mirrors their shape.
5. `product/specs/demo-videos.md:15` already states the narration reporting rules; add the missing-or-extra-argument usage rule there beside them.

## Implementation steps

1. In `scripts/demo-video/narration.test.mjs`, add 'reports the usage line on stderr when an extra argument is given' to the runner describe beside the missing-name case, as named in the Tests section. If the new case fails against the current logic, fix the guard in `runNarration` in `scripts/demo-video.mjs` minimally so any argument count other than one prints the usage line. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add beside the narration paragraph that `narration` with no name or with an extra argument prints `usage: demo-video narration <name>` to stderr, prints nothing to stdout, and exits non-zero. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/narration.test.mjs`: 'reports the usage line on stderr when an extra argument is given' — with a readable two-passage fixture demo written, the runner over `demo-video narration example extra` exits 1 with empty stdout and stderr exactly `usage: demo-video narration <name>\n` (requirement 1); a guard that rejects only zero arguments instead prints missing blocks for `example` to stdout with empty stderr and fails.
- The preserved-behavior tests named above must keep passing unchanged, in particular the missing-name narration case, the one-argument missing-blocks case and the `check` extra-argument case.

## Out of scope

- Changing the narration usage guard, its message, or the dispatch in `scripts/demo-video.mjs`: the current logic already states the promised extra-argument behavior, and the entry names only the missing discrimination.
- Adding extra-argument cases for handlers that already have them (`check` and `pull`): their discrimination already exists.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily change the guard in `runNarration` in `scripts/demo-video.mjs` to reject only zero arguments, run `npm --silent run check:diff -- --quiet`, and confirm exactly the new extra-argument case fails while the missing-name case still passes; restore the `args.length !== 1` guard and confirm the check is green. The change is incomplete if the zero-only guard passes the new case.
