# Resynchronize harness terminals with the PTY's live screen

**Complexity: 6/10** — ~230 added lines across a new serializer module and 9 existing files, 8 requirements, 12 test scenarios (p=6.30).

## Goal

A harness terminal is a stateful emulator fed an incremental stream. When a terminal attaches to an already-running harness — the reload a browser performs after discarding an idle tab, a second window, or a reconnect after the socket was replaced — it receives only output from that moment on. The harness TUI keeps drawing diffs against a screen the terminal never had, so the display stays blank or garbled, and the modes the TUI enabled at startup (alternate screen, mouse tracking and its encoding, bracketed paste, hidden cursor) are never set, which is why the terminal stops responding to the mouse. The server already mirrors every local harness PTY in a headless terminal for its screen captures; this change lets an attaching terminal adopt that mirror's state so it starts from the screen as it actually is.

## Requirements

1. A terminal that attaches to a harness PTY adopts that PTY's current visible screen: the same rows and cells with their colors and text attributes, at the mirror's dimensions.
2. It adopts the active buffer: the alternate-screen content when the harness is in the alternate screen, the normal screen otherwise.
3. It adopts the cursor position and whether the cursor is visible or hidden.
4. It adopts the terminal modes the harness has set: mouse tracking protocol, mouse encoding mode, bracketed paste, application cursor keys, application keypad, insert, origin, reverse wraparound, focus reporting, and wraparound.
5. The adopted state is a self-contained sequence applied in stream order among live PTY output: everything the client received before it is applied before it, everything after is applied after it, and the client needs no extra state to consume it.
6. A harness terminal requests the resynchronization every time it mounts, and again whenever the connection reconnects after being lost.
7. A PTY with no server-side mirror (a shell tab, an inline terminal card, or a remote harness) is unaffected: the request is a no-op and nothing is sent.
8. A resynchronization reply reaches only the client that requested it.

## Design decisions

- **Reuse the existing mirror.** `HarnessScreenReader` already parses every byte of a local harness or ssh PTY into a headless xterm and resizes with it. Serializing that terminal is the authoritative answer; a second screen model or a raw-byte replay would either duplicate it or need the whole output history.
- **Serialize from the parsed buffer, not the raw stream.** `IBuffer`/`IBufferCell` give the visible cells with colors and attributes, and `IModes` gives the public modes, so the snapshot is exactly what the harness has drawn rather than a guess about which escape sequences mattered.
- **Track the two states `IModes` does not expose.** Mouse encoding (1005/1006/1015/1016) and cursor visibility (25) are tracked from DECSET/DECRST through CSI handlers registered on the headless terminal's own parser, so a sequence split across PTY chunks is still read correctly.
- **The snapshot travels as an ordinary `pty` data event addressed to the requester.** The ws-scoped reply callback already writes arbitrary server events to one socket, and the client already routes per-PTY data to the mounted terminal. That keeps stream ordering for free: no new server event type and no client-side buffering.
- **Emit a hard reset first.** RIS clears whatever the terminal held from before the gap (stray charsets, margins, saved cursor, partial escape sequences), then the snapshot restores what is known. Without it a terminal cut mid-sequence can keep mis-parsing the snapshot itself.
- **Do not restore scroll margins, the saved cursor, or the cursor style.** They are not readable from the public buffer API, and a wrong guess is worse than a default; harness TUIs do not rely on them.
- **The client asks, the server answers.** Only the client knows which terminals it has mounted; pushing a reset on every connect would wipe healthy terminals.
- **Request on mount and on reconnect.** Mount covers a fresh page (tab discard, reload, second window); reconnect covers the same terminal surviving a lost socket, whose screen can have missed output.

## Preserved behavior

1. Screen captures and the auto-approve/busy-status pipeline keep reading the same mirror unchanged, and a capture still happens about a second after output settles. Representative test: `src/harness/screen.test.ts` "captures the screen 1s after a data event".
2. The client's early-output buffer still replays bounded output to a terminal that mounts late, and a PTY with no mirror still receives that replay alone. Representative test: `web/src/shared/ws/ws.test.ts` "attachPty flushes buffered data then routes live".
3. PTY input, resize, and kill keep their ownership checks and behavior. Representative test: `src/controller/tab-adapter.test.ts` "ignores plugin input and resize for a terminal owned by another tab".
4. A disconnected client still loses terminal output produced while it was away; the resynchronization only repairs the terminal's state afterwards. Representative test: `product/specs/sleep-and-resume.md` behavior is covered by `web/src/client-page-lifecycle.test.ts`.
5. Harness exit, tab close, and recording teardown keep disposing the mirror exactly once. Representative test: `src/harness/runtime-registry.test.ts` release-on-exit cases.

## Assumptions

- `src/harness/screen.ts:41` constructs the mirror with `allowProposedApi: true`, so `term.buffer.active` and its cell API are readable at runtime.
- `src/terminal-runtime/manager.ts:19` `get(id)` resolves the runtime installed for a PTY, and `src/harness/runtime.ts:22` exposes its `reader`.
- `web/src/shared/ws/ws.ts:79` `onConnectionStatus` publishes `connected` only when a socket opens, so a listener that fires on it fires on reconnects and not on subscription.
- xterm.js invokes a CSI handler registered under one parameter id with the whole parameter list of each matching sequence, which is what lets one handler watch several DEC private modes.
- The snapshot is a point-in-time state taken once the mirror's write queue drains; output that reaches the server in the few milliseconds between the request and the drain is overwritten by the snapshot and is repainted by the harness on its next update. The window is bounded to one instant, where today the divergence is permanent.

## Existing functionality

1. `src/harness/screen.ts:28` `HarnessScreenReader` mirrors every harness and ssh PTY into a headless terminal and follows resize events; it is the exact state a resynchronization needs, so the terminal is reused rather than rebuilt.
2. `src/message/reply.ts:5` `Reply = (event: ServerEvent) => void` and `src/index.ts:59` `sendPty` show that a `pty` event can be written to one socket or broadcast, so the snapshot needs no new transport.
3. `web/src/shared/ws/ws.ts:254` `attachPty` already routes `pty` data per id to the mounted terminal and buffers it when none is mounted, so a snapshot sent as `pty` data lands in the right terminal in order.
4. `web/src/shared/ws/ws.ts:79` `onConnectionStatus` already reports reconnect transitions, which is the signal the reconnect-triggered request needs.

## Implementation steps

1. **`src/harness/screen-snapshot.ts`** (new) — export `MouseEncodingMode = 1005 | 1006 | 1015 | 1016`, `ScreenSnapshotOptions = { mouseEncodingMode?: MouseEncodingMode; cursorVisible: boolean }`, and `serializeScreen(term: Terminal, options: ScreenSnapshotOptions): string`. It emits RIS, disables synchronized output, switches the buffer to match `term.buffer.active.type`, clears the screen, redraws the visible rows from `viewportY` with per-run SGR (attributes, palette and RGB foreground and background) and trailing blank cells trimmed, then restores the modes from `term.modes`, resets every mouse encoding and sets the tracked one, sets cursor visibility, and finally positions the cursor (last, because setting origin mode moves it). Build: `$janissary/scripts/run.mjs check-diff`.
2. **`src/harness/screen.ts`** — track `mouseEncodingMode` and `cursorVisible` with two CSI handlers (`h` and `l`) registered on `this.term.parser` for the `?` prefix, scanning each sequence's whole parameter list for 25, 1005, 1006, 1015, and 1016. Add `snapshot(onReady: (data: string) => void): void`, which writes an empty string with a callback to drain the mirror's queue and then calls `onReady(serializeScreen(...))`, doing nothing once disposed. Build: `$janissary/scripts/run.mjs check-diff`.
3. **`src/protocol/core-rpc.ts`** — add `{ method: 'ptyResync'; params: { id: string } }` beside `ptyResize`. Build: `$janissary/scripts/run.mjs check-diff`.
4. **`src/client-params/core.ts`**, **`src/client-message.ts`**, **`src/message/handler.ts`** — validate `{ id: string }`, declare `ptyResync: 'ack'`, and dispatch it to `controller.ptyResync(message.params.id, send)`. Build: `$janissary/scripts/run.mjs check-diff`.
5. **`src/controller/tab-adapter.ts`** — add `ptyResync(id: string, send: (event: ServerEvent) => void): void`, resolving `managers.terminalRuntime.get(id)?.reader` and sending `{ t: 'pty', id, data }` through `send` when a snapshot is produced. Build: `$janissary/scripts/run.mjs check-diff`.
6. **`web/src/shared/terminal/pty-actions.ts`** and its no-op sibling **`web/src/plugins/ReadOnlyTranscript.tsx`** — add `resync(id)` sending `{ method: 'ptyResync', params: { id } }`, and `onReconnect(listener)`, which subscribes to the transport's optional `onConnectionStatus` and calls the listener on every `connected` phase; the read-only transcript gets no-op implementations so its `PtyActions` stays complete. Build: `$janissary/scripts/run.mjs check-diff`.
7. **`web/src/shared/terminal/useXterm.ts`** — after attaching, request a resynchronization, and subscribe to `onReconnect` for another one; unsubscribe in the effect cleanup. Build: `$janissary/scripts/run.mjs check-diff`.
8. **Specs and user documentation** — add `product/specs/harness.md` § Terminal resynchronization, note the harness repair in `product/specs/sleep-and-resume.md` § Connection status, and the matching sentence in `documentation/user-documentation/getting-started/sleep-and-resume.md` § What a gap loses. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Harness tab terminal** (`web/src/harness/HarnessTab.tsx`) — nothing new is drawn. After a reload, a second window, or a reconnect, the terminal shows the harness's current screen instead of a blank or garbled one, and the harness's mouse behavior (click, drag, wheel) works because the mouse modes are restored. No focus change: the terminal keeps the focus rules in `product/specs/harness.md` § Focus.

## Tests

- `src/harness/screen-snapshot.test.ts` (new):
  - round trip: a source mirror with colored and attributed text, a wide character, alternate screen, mouse drag tracking with SGR encoding, bracketed paste, and a hidden cursor serializes into a fresh terminal whose visible text, modes, cursor, buffer type, encoding, and cursor visibility match the source;
  - trailing blank cells are trimmed while a styled blank cell keeps its row;
  - every mouse encoding mode is reset before the tracked one is set.
- `src/harness/screen.test.ts`:
  - `snapshot` drains pending writes and returns the current screen plus the tracked mouse encoding and cursor visibility;
  - `snapshot` after dispose does nothing.
- `src/controller/tab-adapter.test.ts`:
  - `ptyResync` sends the mirror's snapshot as a `pty` event for the requesting PTY;
  - `ptyResync` for a PTY with no runtime sends nothing.
- `web/src/shared/terminal/pty-actions.test.ts`:
  - `resync` maps to the `ptyResync` RPC;
  - `onReconnect` fires on a `connected` phase and stops after unsubscribe, and is a no-op when the transport reports no connection status.
- `web/src/shared/terminal/useXterm.test.tsx`:
  - mounting requests a resynchronization after attaching;
  - a reconnect reported by the transport requests another one.

## Out of scope

- Remote harnesses: their mirror runs on the far host, and the far side's capture round trip is a separate change.
- Restoring scrollback history, scroll margins, the saved cursor, or cursor style.
- Shell tabs and inline terminal cards: they have no server-side mirror, so they keep today's bounded early-output replay.
- Changing the documented rule that output produced while disconnected is not replayed; the gap stays, but the terminal no longer stays divergent afterwards.

## Verification

`$janissary/scripts/run.mjs check-diff` passes clean, including the new tests.

Live: start a scratch instance, run `harness opencode --no-workspace --offline`, then open the same address in a second page of the same browser context. Before the fix the second page's terminal is blank, lacks the `enable-mouse-events` class, and typing there paints stray text with no TUI around it; after the fix it shows the same screen text as the first terminal, carries `enable-mouse-events`, and typed text lands in the TUI's input line on both. A second run reconnects a page by taking it offline through CDP while another client makes the harness emit output, and confirms the terminal resynchronizes instead of staying stale after the connection returns.
