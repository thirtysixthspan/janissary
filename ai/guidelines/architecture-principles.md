# Architecture principles

Prefer the smallest change that satisfies these constraints. If a request conflicts with one, surface the conflict for a design decision before proceeding.

## 1. The server is the single source of truth; the client is a thin projection

The server owns application state and decides what to show. It validates every request, flattens transcripts with `flattenBuffer`, and sends the authoritative state over the existing WebSocket, including `BufferLine[]` per tab. The client renders that state and sends intents (`{ method, params }`). Its only owned state is transient and view-local, such as scrolling, modals, and cursors. Keep transcript derivation and all other shared computations exclusively on the server. Send their results to the client when it needs them.

## 2. Each agent is one session object that owns its state

Put new per-agent state on the `Tab` record in `src/tab/types.ts`, owned by `TabManager`. It holds the view discriminant and payload, log, command history, and runtime state such as `cwd`, `busy`, `context`, and `queue`. Access runtime state through `src/tab/runtime.ts` and narrow payloads with `src/tab/view-guards.ts` without non-null assertions.

Treat the tab as the owner of its shell, PTYs, browser, schedule, and connections, including the core ACP session for a plugin tab that opts in. Access or mutate owned state only through the owner's methods. Existing resource managers still keep some label-keyed maps. Never add another per-agent `Map<label, …>`.

## 3. The controller dispatches; feature services execute

Keep intent mapping and delegation in the controller. Put business logic in the feature that owns it. When adding a controller method, check whether a feature module should own it. Follow the [file-size and extraction rules](code-guidelines.md#file-size).

## 4. Parse pure, execute effectful — and never blur the seam

A parser is pure and returns structured data or `{ error }`. Put all I/O and effects, including subprocesses, filesystem access, state mutations, and transcript writes, in the execution layer that consumes that result.

## 5. One command, one definition — delete shadow systems

Define each new application command in `src/commands/<name>.ts` and register it in `src/commands/index.ts`. Use one definition and one execution path through `CommandManager`, including when a caller captures output. The core executor resolves the registry entry and awaits its `run`. A `Command` owns its `name`, `match`, and `run`. Use the `Managers` argument to reach resource owners and the shared `CommandInvocationContext` for invocation metadata. Forbid pre-registry command branches, parallel handlers, and per-command host contexts. Reserve only names for actual routes. Remove dead paths and migration scaffolding in the same change.

## 6. Every acquire has a matching release (symmetric lifecycle)

Define acquisition and teardown together at the resource owner. Give an agent one disposal entry point that releases everything it owns when the tab closes or the app shuts down. Include its workspace clone, served-file references, DB connection attributions, and message context where applicable, along with the resources in §2. Add teardown in the same change that adds a resource.

## 7. One wire contract, shared — not mirrored

Expose all wire types through `src/protocol.ts`, with one definition per shape. The client imports them through `@shared/protocol`. Forbid local copies or equivalent structural types in `web/src/`. Server modules may import owner-defined types directly under the [direct-import rule](imports-and-barrel-files.md). When introducing a runtime `@shared` import, verify `paths` in `web/tsconfig.json`, `resolve.alias` in `web/vite.config.ts`, and the client project in `vitest.config.ts`.

## 8. Synchronize by minimal, ordered change — not whole-world snapshots

Prefer targeted updates over full views. Full-view broadcasts on frequent mutations such as shell keystrokes or ACP chunks scale with the entire view. For large or high-frequency state, consider per-tab updates and a sequence or version that lets a reconnecting client detect gaps and replay or resynchronize. Avoid building new contracts that rely on complete snapshots on every event.

## 9. Local-first security is an enforced, tested invariant

Apply the existing loopback boundary, per-session token checks, and Host/Origin allowlist to new ingress, including HTTP routes, RPCs, served files, and spawned-process entry points. Require the token on WebSocket upgrade. Serve local files only through the explicit `/open/<id>` allowlist. Re-derive the threat model before widening reach, including binding beyond `127.0.0.1` or admitting unauthenticated requests. Test new ingress under [Testing practices](testing-practices.md#what-to-cover).

## 10. Specs and docs are source of truth — and they evolve with the code

Use `product/specs/` as the authority when behavior is ambiguous. Update the matching spec and [behavior tests](testing-practices.md#what-to-cover) in the same change as the behavior. Update affected guidelines and the `AGENTS.md` project structure in the same change as the architecture. Fix stale architecture docs when you find them.

## How to use these

Before opening a PR, check principles 2–7. For a new feature, default to a feature module, session-owned resources, one command definition where applicable, controller delegation, a spec update, and tests.
