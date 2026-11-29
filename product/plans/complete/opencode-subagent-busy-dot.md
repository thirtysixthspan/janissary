# fix(harness): keep opencode's busy dot alive while a subagent is working

**Complexity: 3/10** — ~8 added lines in one production file, 7 requirements and 8 test scenarios (p=4.65).

## Goal

The reported bug is that "the latest opencode is not showing a blinking dot when working, for example
when work is happening in sub agents, and the unread flag is being thrown from time to time when work
is not yet complete. this happened after a version upgrade." A live capture of opencode 2.4.1 shows
why: once the parent finishes its message and hands work to a subagent, the rendered footer drops both
the progress bar and the `esc interrupt` hint and shows only `↓ 1 subagent`. The busy classifier only
recognizes the older 1.17.18 signals, so it reads that frame as idle, stops the dot, and — after the
two-capture debounce — badges the tab unread while the subagent is still working. This fix teaches the
opencode busy detector to read the new subagent indicator so the dot keeps blinking and no unread
badge is raised while that work is in flight.

## Requirements

1. An opencode screen whose footer reports one running subagent (`↓ 1 subagent`) is classified busy.
   Bug: "not showing a blinking dot when working, for example when work is happening in sub agents".
2. An opencode screen whose footer reports several running subagents (`↓ 2 subagents`) is classified
   busy. Observed footer form: `↓ 1 subagent · 12.0K (1%)  ctrl+p commands`.
3. Repeated subagent captures keep the tab busy and do not badge it unread. Bug: "the unread flag is
   being thrown from time to time when work is not yet complete".
4. An opencode screen with a progress-bar run of block/dot glyphs remains classified busy. Requirement
   quoted from the existing behavior in `src/harness/busy-classify.ts:50-54`.
5. An opencode screen with an `esc interrupt` or `esc to interrupt` footer remains classified busy.
   Requirement quoted from the existing behavior in `src/harness/busy-classify.ts:52`.
6. An opencode idle input-box frame with no progress bar, interrupt hint, or subagent indicator remains
   classified ready. Requirement quoted from the existing test in `src/harness/busy-status.test.ts`.
7. The static OpenCode title continues to be ignored by the opencode detector. Requirement quoted from
   the existing test "ignores the static OpenCode title entirely".

## Design decisions

- The new signal is recognized in `classifyOpencodeScreen`, the single opencode busy predicate in
  `src/harness/busy-classify.ts`, so both the local `busyStatusHandler` and the remote
  `BusyTracker`/`serve-processes-detect.ts` paths inherit the fix without separate changes.
- Recognition is a footer-pattern check for a downward arrow, a count, and the word `subagent` (with an
  optional plural `s`). This matches the live capture (`↓ 1 subagent`) and tolerates multiple
  subagents, without depending on the animated progress bar or session-tab spinner that may not be
  present once the parent has finished speaking.
- The existing progress-bar and interrupt-hint checks stay as they are; the subagent check is an
  additional busy signal, not a replacement, so older opencode versions keep working.
- No change to `BusyTracker` or `applyBusyTransition`: keeping the frame classified busy means no
  busy→ready transition commits, so the dot stays lit and `markUnread` is never reached. The unread
  badge on a genuine completed turn still works exactly as before.
- The functional spec's opencode bullet is updated to name the new signal; no other spec or public
  documentation describes the opencode recognition details.

## Preserved behavior

1. The opencode progress-bar frame is still classified busy, and the frame is not read as idle while
   the bar is present. Pinned by the existing test `is busy for a progress-bar run of block/dot glyphs`
   in `src/harness/busy-status.test.ts`.
2. The opencode `esc interrupt` footer is still classified busy, and the interrupt hint is not treated
   as an idle prompt. Pinned by the existing test `is busy for the interrupt-hint footer` in
   `src/harness/busy-status.test.ts`.
3. The opencode idle input-box frame is still classified ready, and the detector does not leave a dot
   blinking once the harness is truly at its prompt. Pinned by the existing test `is ready for the idle
   input-box frame` in `src/harness/busy-status.test.ts`.
4. An opencode turn that genuinely completes still marks a hidden tab unread, and the new subagent
   check does not suppress that badge. Pinned by the existing test `codex/opencode: a recap-shaped last
   line does not suppress markUnread (claude-only exemption)` in `src/harness/busy-status.test.ts`.

## Assumptions

1. The opencode version in use is the one that renders `↓ N subagent` in its footer; this was observed
   directly from `opencode v2.4.1` launched with `opencode --auto --standalone` and captured through a
   node-pty + `@xterm/headless` screen reader (`src/harness/screen.ts:36` uses the same capture shape).
2. `classifyOpencodeScreen` is the only opencode busy predicate; `src/harness/busy-classify.ts:71-73`
   maps `opencode` to it in `BUSY_TABLE`, and `src/harness/busy-status.ts:59` calls it through
   `classifyBusy`.
3. The older signals are still recognized; `src/harness/busy-classify.ts:51-52` reads `/[■⬝]{4}/` and
   `esc interrupt` / `esc to interrupt`.
4. The bug's unread symptom is downstream of the busy classification; `src/harness/busy-status.ts:63-65`
   raises unread on a committed busy→ready transition, and line 97-99 applies a busy transition by
   clearing unread.

## Existing functionality

1. The opencode busy predicate `classifyOpencodeScreen` in `src/harness/busy-classify.ts:50-54`.
2. The harness screen capture that supplies the footer text, `HarnessScreenReader` in
   `src/harness/screen.ts:27`.
3. The shared busy tracker that debounces ready readings, `BusyTracker.observe` in
   `src/harness/busy-status.ts:51`.
4. The regression-test fixtures and table-driven opencode tests in
   `src/harness/busy-status.test.ts:102-119` and the `busyStatusHandler debounce` block.

## Implementation steps

1. Add a footer-pattern predicate for a running subagent in `src/harness/busy-classify.ts` beside the
   existing opencode helpers. It matches a downward arrow followed by a count and `subagent` (with an
   optional plural), and returns a boolean. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Call that predicate from `classifyOpencodeScreen` as a third busy signal, after the progress-bar and
   interrupt-hint checks. Keep both older checks and their order unchanged. Build command:
   `$janissary/scripts/run.mjs check-diff`.
3. Add the regression coverage already written red in `src/harness/busy-status.test.ts`: the two
   `classifyBusy` cases for single and plural subagent footers, and the `busyStatusHandler` case that
   feeds repeated subagent frames after a progress bar and asserts the dot stays busy with no
   `markUnread`. Confirm they pass with the fix and still fail with it reverted. Build command:
   `$janissary/scripts/run.mjs check-diff`.
4. Update the opencode bullet in `product/specs/harness.md` under **Busy/ready status** so it names the
   subagent footer as a working signal and says the absence of all three signals means idle. Build
   command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The tab strip's colored dot for an opencode harness tab keeps blinking while the subagent footer is
   present, with no flicker when the parent hands work off.
2. The dot stops blinking only when the screen shows none of the three busy signals — progress bar,
   interrupt hint, or subagent footer — and that idle reading holds for two consecutive captures.
3. No unread badge appears on a hidden opencode tab during subagent work; a badge still appears on a
   genuine completed turn, matching the existing unread rules in `tabs.md`.
4. The change touches no layout, controls, or key bindings — only whether the existing dot and badge are
   lit, through the same host state the harness already uses.

## Tests

1. `src/harness/busy-status.test.ts` — `is busy for a footer reporting a running subagent, with no bar
   or interrupt hint` covers requirement 1 and was watched failing against the unfixed code.
2. `src/harness/busy-status.test.ts` — `is busy for a footer reporting several running subagents`
   covers requirement 2.
3. `src/harness/busy-status.test.ts` — `opencode: a running subagent keeps the dot busy and raises no
   unread badge` covers requirement 3 and was watched failing against the unfixed code.
4. The existing opencode progress-bar, interrupt-hint, idle-frame, and static-title tests continue to
   cover requirements 4–7 without modification.

## Out of scope

- Detecting subagent activity through any other opencode surface, such as the Braille spinner in the
  session-tab strip or the `↓ N subagent` count in the top row. Only the footer indicator is read.
- Changes to `BusyTracker`, the ready debounce, the unread dwell, or the idle escalation.
- Auto-approve and auto-resume detectors, which have their own screen predicates.
- New support for opencode versions whose busy signal is neither a progress bar, an interrupt hint, nor
  a subagent footer.
- A dedicated `busy-classify.test.ts`; the existing `busy-status.test.ts` already hosts this area's
  classification tests and fixtures.

## Verification

1. `$janissary/scripts/run.mjs check-diff` — lint, incremental typecheck, and the related server tests
   all pass, including the three new regression tests.
2. Re-run the reproduction: feed the captured opencode 2.4.1 subagent footer (no bar, no interrupt
   hint, `↓ 1 subagent`) through `classifyBusy` and through `busyStatusHandler`; the classifier returns
   busy and the handler leaves the dot busy with no unread badge. Before the fix both returned the
   wrong result.
3. Live end-to-end check: build a scratch instance with the fix, attach the tab browser, and observe a
   harness tab running opencode through a subagent turn. The tab's dot must keep blinking after the
   parent finishes speaking and while the footer reads `↓ N subagent`, with no unread badge; if the
   attached browser or the scratch start is unavailable, record that as the reason a live check was
   not possible.
   - Outcome: **not possible for the specific scenario.** A scratch instance was built, started, and
     driven through the attached browser with a uniquely-labelled harness tab launched with a
     subagent prompt. The tab's dot stayed busy and no unread badge appeared across all 79 work
     samples, but the harness screen stayed at a progress spinner and never rendered the
     `↓ N subagent` footer (the scratch harness, run with an isolated `HOME` and no opencode OAuth,
     did not produce the delegated turn's footer). The busy dot there is explained by the progress
     bar the old classifier already handles, so the live run does not prove the new signal; the
     red-then-green regression tests and the direct step-1 capture are the evidence for that.
     Teardown: both scratch instances were already gone when the stop command ran (`no running janus
     instance`), and the scratch roots and drivers were removed.
