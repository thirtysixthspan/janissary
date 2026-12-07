# Harness delegation 17: serialize automated writes and replay held human input

**Complexity: 3/10** — ~70 added lines, 3 requirements, 5 scenarios (p=4.64).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-15-delivery.md`.

## Goal

Typing a delegated prompt is a short automated paste followed by a delayed Enter. If the human types during that window, the two writers interleave and the prompt is corrupted. This subplan adds a generation-aware write boundary: human input is held during the paste-and-submit, replayed in order afterward to the same live PTY, and discarded if the PTY closes or is replaced first. Janissary's other prompt writers go through the same boundary.

## Requirements

1. During the short automated paste-and-submit operation, human terminal input is held and replayed in order after submission to the same live PTY. (Source requirement 42.)
2. The held buffer is torn down if the PTY closes or changes before replay. (Source requirement 42.)
3. The paste and submit are serialized with other Janissary prompt writes. (Source design decision “Use existing observers plus an empty composer check.”)

## Design decisions

- **The boundary is keyed by PTY identity plus a generation.** A write acquires the boundary for one PTY id and records the generation it saw. Held input is replayed only if the same id is still live at the same generation. A close or a replacement bumps the generation and drops the buffer.

- **Hold is short and bounded.** It covers only the paste and the Enter delay, not the child's whole turn. After the Enter is written, the buffer replays immediately in arrival order.

- **All automated prompt writers share it.** The delivery queue, the schedule manager's prompt delivery, and the `send` command acquire the same boundary, so two automated writers cannot interleave either. Human keystrokes are the only input that is held rather than queued.

- **Teardown is idempotent.** Closing the PTY, replacing it, or ending the run releases the buffer once and leaves no listener behind.

## Preserved behavior

None found. Existing writers keep their observable behavior; they only acquire a boundary that is free when no automated write is running.

## Assumptions

None found beyond the source's own wording.

## Existing functionality

1. `src/harness/input.ts:19` defines `typeIntoHarness`, the paste-and-submit writer used by the schedule manager (`src/schedule/manager.ts:238`) and the `send` command (`src/commands/send.ts:23`). The boundary wraps this one function rather than each caller.
2. `src/schedule/manager.ts:238` and `src/commands/send.ts:23` are the existing prompt-injection call sites the source names. Both keep their current behavior.

## Implementation steps

1. Add `src/harness/write-boundary.ts`, beside `input.ts` rather than under `src/harness/delegation/`, because the boundary is shared by delegation, the schedule manager, and the `send` command. It carries acquire, release, hold, replay, and invalidate operations, keyed by PTY id and generation.
2. Wrap `typeIntoHarness` so its paste and Enter run inside the boundary, and hold PTY input from human sources during that span.
3. Register the PTY close and replacement hooks in `src/pseudoterminal-manager.ts`, which owns the boundary instance: it creates the boundary over the PTY write path, exposes a human-input entry that holds keystrokes while an automated write owns that PTY, and invalidates a PTY's held buffer on close, exit, kill, replacement, or shutdown. Update `src/controller/tab-adapter.ts` so client keystrokes use that human-input entry, and update its fixture in `src/controller/tab-adapter.test.ts` for the changed call. These three files are outside the plan's original list but are needed because human input enters the app only through the adapter and the PTY manager owns the PTY lifecycle the boundary is keyed by.
4. Route the delivery queue and the existing automated writers through the same boundary.
5. Extend `src/harness/delegation/delivery.test.ts` with the cases below.
6. Update `product/specs/harness.md` (Input model) with the held-and-replayed behavior, since the build workflow requires every delivered feature to be reflected in the functional specs and the plan names no spec file.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/delegation/delivery.test.ts`:

- Human input typed during a paste is held and replayed in order after the Enter.
- Two automated writes do not interleave; the second waits for the first.
- Closing the PTY during the paste drops the held buffer.
- Replacing the PTY during the paste drops the held buffer and the replay does not reach the new one.
- Input typed after the boundary is released goes straight through.

## Out of scope

- Composer gating and the prompt queue (subplan `harness-delegation-15-delivery.md`).
- Event prompts (subplan `harness-delegation-16-event-delivery.md`).
- Remote PTY writes (subplan `harness-delegation-20-remote-run-host.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then start a delegated child and type into its terminal during the first prompt's paste. Confirm the typed text appears after the submitted prompt, in order, and that killing the PTY mid-paste loses the buffer instead of delivering it to a replacement.
