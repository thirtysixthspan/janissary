# Harness delegation 19: carry child projections over the existing remote channel

**Complexity: 4/10** — ~80 added lines across 4 remote files, 4 requirements, 7 scenarios (p=5.16).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-8-harness-tool.md`.

## Goal

The near side needs to know which delegated children exist so it can project their tabs, but the authoritative run state stays on the far side. This subplan adds the minimal frames for child creation, lifecycle edges, and closure, with typed payloads beside their decoders, and wires them through the session router together with their protocol and channel declarations.

## Requirements

1. `src/remote/protocol-frames.ts`, its frame decoders under `src/remote/frame/`, and `src/remote/channel/sessions.ts` are extended together. (Source implementation step 5.)
2. Remote payloads are placed with their wire definitions and decoding under `src/remote/frame/`. (Source final implementation notes.)
3. Frames carry only the child identity, title, and lifecycle edges needed to create and close the projected tab. Progress, questions, and run result state stay on the execution host. (Source implementation step 5.)
4. Child creation and terminal outcome travel with the stable process and run IDs, ordered on the caller's existing SSH channel. (Source design decision “Ordered updates on the caller's existing SSH channel.”)

## Design decisions

- **Three narrow frame kinds.** A child-created frame carries the process ID, run ID, title, harness name, and caller label. A child-state frame carries the run ID and one lifecycle edge. A child-closed frame carries the run ID and its terminal status. Nothing else crosses.
- **Typed payloads live with their decoder.** Each frame's payload type and guard sit in `src/remote/frame/` beside the existing decoders, following the existing family layout rather than a shared bag of fields.
- **The session router routes by process ID.** `SessionRouter` keeps the existing listener map and holds a child frame until its tab registers, exactly as it holds output during an attach.
- **The protocol version moves once.** Adding frame kinds is a protocol change; bump the version in `src/remote/protocol.ts` according to its existing rule, and keep the existing mismatch refusal for older peers.

## Preserved behavior

None found. Existing frame kinds and their routing are unchanged.

## Assumptions

None found beyond the source's own wording.

## Existing functionality

1. `src/remote/protocol-frames.ts` declares the client and server frame unions; add the child frames to the server union.
2. `src/remote/frame/decode.ts` dispatches to the per-family decoders; `src/remote/frame/decode-lifecycle.ts` shows the existing lifecycle family shape to follow.
3. `src/remote/channel/sessions.ts:46` `SessionRouter` already routes output, history, gate events, busy transitions, resume events, and exits, and holds frames during an attach. Add the child frames to the same router instead of a parallel listener.
4. `product/specs/remote-server.md` describes the framed protocol and the Attach inventory; update it here for the new frames.

## Implementation steps

1. Add the child-created, child-state, and child-closed frame types to the server frame union with their payload types.
2. Add decoders under `src/remote/frame/` and register them in the decode dispatch.
3. Add router methods that deliver each frame to the listener for its process ID, holding it during an attach window as output is held. Routing them also reaches `src/remote/channel/dispatch.ts`, the process-id-keyed dispatch into `SessionRouter`, and `src/remote/channel/pending.ts`, whose held-frame union must admit them so a frame that arrives before its tab registers is replayed; `src/remote/base64-fields.ts` gains an empty binary-field entry for each new frame because its declaration is exhaustive over the frame union. `src/remote/protocol-frames.ts` is already at the 200-line limit, so the cohesive run-clone pair moves into `src/remote/run-clone-frames.ts` the way `sql-frames.ts` already holds the SQL family, with `src/remote/channel/requests.ts`, `src/remote/channel/agent-requests.ts`, and `src/remote/channel/index.ts` importing the action type from its new home.
4. Emit the frames from the far-side run service at launch, on each lifecycle edge, and at settlement. That run service is delivered by `harness-delegation-20-remote-run-host.md`, so this subplan delivers the frame contract and caller-side routing it will emit into, and leaves the far-side wiring to that subplan.
5. Bump the protocol version once, add its history note, and update `src/remote/protocol.test.ts`, which pins the literal at `src/remote/protocol.test.ts:1433` and requires the history comment to name the current version at `src/remote/protocol.test.ts:1445`.
6. Extend `src/remote/channel/sessions.test.ts` and `src/remote/serve-mcp.test.ts` with the cases below.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/remote/channel/sessions.test.ts` and `src/remote/serve-mcp.test.ts`:

- A child-created frame decodes and routes to the listener for its process.
- Lifecycle edges arrive in order for one run.
- A child-closed frame carries the terminal status and is delivered once.
- A frame arriving before its tab registers is held during an attach and delivered after.
- A malformed payload is refused by the decoder.
- A frame for an unknown process outside an attach is dropped without a crash.
- No frame carries progress text, question text, or the final answer.

## Out of scope

- Building the projected tab in the tab manager (subplan `harness-delegation-22-remote-child-projection.md`).
- The reconnect window (subplan `harness-delegation-23-remote-reconnect.md`).
- Far-side run execution (subplan `harness-delegation-20-remote-run-host.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then attach to a remote session with a delegated child, capture the channel frames, and confirm the sequence for one run is one created frame, ordered state frames, and one closed frame, with no answer or question text in any of them.
