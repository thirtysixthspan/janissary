# fix(sandbox): move the denied browser port band below the OS dynamic port range

**Complexity: 4/10** — 7 requirements and 8 test scenarios over ~15 added lines in 2 files (p=4.93)

## Goal

Launching an opencode harness in a workspaced tab on macOS sometimes dies at startup with `UnknownError: An error occurred in Effect.tryPromise … ClientError: Transport: EPERM: Was there a typo in the url or port?`. opencode 2.x launched with `--standalone` starts a private server on an OS-assigned loopback port and its TUI connects to it. macOS hands out those ports from its dynamic range, 49152–65535. The Seatbelt harness profile denies outbound connections to every port in 65280–65535, the reserved e2e browser band at the very top of that same range. Whenever the OS picks one of those 256 ports (about 1 launch in 64), the TUI's connection to its own server is refused with EPERM and the harness exits. The same collision hits any process inside the sandbox that listens on port 0 and connects back, including MCP servers a harness starts itself (the `easel` MCP server in the reporting session failed the same way on port 65488). Moving the band out of every common OS dynamic range removes the collision for every such process while keeping the browser boundary static.

## Requirements

1. A process confined by the workspace sandbox that listens on an OS-assigned loopback port can always connect to it: no port in the denied browser band lies in an OS dynamic port range. From the issue: "issue happens on launch of opencode harness" with `Transport: EPERM`.
2. The denied band lies entirely below 32768, the lowest default dynamic range start among the hosts Janissary runs on (Linux 32768, macOS and Windows 49152).
3. The band still holds 256 ports, so the cap on concurrent browsers is unchanged.
4. Every e2e browser port is still drawn from the band, and the harness profile still denies the whole band.
5. Guard ports, the local MCP server's port, and a `remote-serve` far-side MCP port are drawn from the whole dynamic range 49152–65535 and never from the band.
6. A guard or MCP draw that lands inside the band (only possible under a stubbed draw) still normalizes into the guard range rather than leaving it.
7. When the band is full, the launch still fails with `no free e2e browser port between <first> and <last>`, naming the new band.

## Design decisions

- Put the band at 32512–32767, the 256 ports directly below Linux's default dynamic range start. That places it below macOS's and Windows' 49152 as well, so no OS-assigned port lands in it on any supported host ([Assumption 1](#assumptions)). The port choice is the whole fix: the profile clause, the allocator, and the deny rule already derive everything from `BROWSER_PORT_BAND_FIRST`.
- Draw guard ports from the full dynamic range `49152 + 16384` instead of "the dynamic range minus its tail". The band no longer overlaps that range, so the subtraction is no longer needed.
- Keep the band static and enumerated. The boundary still has to be known without reference to a launch, which is why it is a band ([Assumption 2](#assumptions)).
- Do not touch the opencode launch command. Pinning opencode to a fixed port would only fix opencode, while other port-0 listeners (MCP servers, a harness's dev server) would still collide.

## Preserved behavior

1. Every band port and no port outside it appears in the profile's deny clause. The regression to prevent is a confined harness that can reach a browser's private port. Pinned by `src/sandbox/browser/spawn.test.ts` "denies the whole band…" cases that check `BROWSER_PORT_BAND_FIRST`, `BROWSER_PORT_BAND_LAST`, and the clause count.
2. Allocation fills the band and then throws, naming the band, instead of binding outside it. The regression to prevent is a browser bound on an undenied port. Pinned by `src/browser/e2e-ports.test.ts` "fills the band and then throws, naming it, rather than binding outside it".
3. A guard drawn inside the band still lands outside it. The regression to prevent is a guard port the owning harness cannot reach. Pinned by `src/browser/e2e-ports.test.ts` "keeps the guard out of the band even when its draw lands inside it".
4. A first-start MCP server whose draw lands in the band persists a reachable port. The regression to prevent is an MCP endpoint a confined harness cannot reach. Pinned by `src/mcp/manager-port.test.ts` "binds and persists a reachable port outside the denied band when the draw lands inside it".
5. A `remote-serve` far-side MCP endpoint never listens in the band. Pinned by `src/remote/serve-mcp.test.ts` "listens below the denied browser band when the draw lands inside it" (renamed to say "outside").

## Assumptions

1. macOS's dynamic range is 49152–65535 (`sysctl net.inet.ip.portrange.first` → `49152`, `.last` → `65535` on the reporting host). Linux defaults to 32768–60999, and Windows defaults to 49152–65535.
2. The band is denied statically because a Seatbelt profile is fixed for the life of the process it wraps: `src/sandbox/browser/ports.ts:4` "A Seatbelt profile is fixed for the life of the process it wraps".
3. The band currently sits at the top of the dynamic range: `src/sandbox/browser/ports.ts:13` `BROWSER_PORT_BAND_FIRST = 65_280`, and `src/browser/e2e-ports.ts:29` `GUARD_COUNT = PORT_COUNT - BROWSER_PORT_BAND_COUNT`.
4. opencode is launched with `--standalone`, which gives each tab its own private server: `src/harness/index.ts:41` `echo --standalone`.

## Existing functionality

1. `src/sandbox/browser/ports.ts:28` `bandFilters` builds the deny clause from `BROWSER_PORT_BAND_FIRST` and `BROWSER_PORT_BAND_COUNT`, so moving the constant moves the clause.
2. `src/browser/e2e-ports.ts:49` `claimPort` normalizes any draw into its target range, so a stubbed in-band draw for a guard still yields a guard-range port.
3. `src/browser/e2e-ports.ts:120` `reserveReachablePort` already serves the MCP server and `remote-serve` from the guard range.

## Implementation steps

1. In `src/sandbox/browser/ports.ts`, set `BROWSER_PORT_BAND_FIRST` to `32_512` and rewrite the header comment: the band sits just below every common dynamic range, so an OS-assigned port never lands in it. Update `src/sandbox/profile.ts`'s comments only if they mention the band's position (they do not). Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/browser/e2e-ports.ts`, draw guard and reachable ports from the whole dynamic range (`GUARD_COUNT` becomes `PORT_COUNT`) and update the comments that describe the band as the range's tail. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the tests that assumed the band sat above the guard range (see Tests), then the spec and user documentation. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/browser/e2e-ports.test.ts`: replace "places the band at the very top of the dynamic range" with a regression test that the band lies entirely below 32768 and therefore below every OS dynamic range (requirements 1, 2), and that it still holds 256 ports (requirement 3). Split "stays inside the dynamic range" so the guard stays in 49152–65535 and the browser port stays in the band (requirements 4, 5).
- `src/mcp/manager.test.ts`: the re-drawn port after an override is not a band port, replacing `toBeLessThan(BROWSER_PORT_BAND_FIRST)` (requirement 5).
- `src/mcp/manager-port.test.ts`: `freeBandDraw` computes the guard port an in-band draw normalizes to with the range's modular arithmetic instead of assuming the same offset, and the persisted port is asserted to be outside the band and inside the guard range (requirements 5, 6).
- `src/remote/serve-mcp.test.ts`: the far-side endpoint is asserted to be outside the band rather than below it (requirement 5).
- The existing "fills the band and then throws" case derives its message from the constants, so it covers requirement 7 with the new band.

## Out of scope

- The opencode launch command and its `--standalone` probe.
- Making the band configurable or reading the host's dynamic range at runtime.
- The stub messages in `src/browser/e2e-server-lazy.test.ts` and `src/browser/e2e-server-launch.test.ts`, which mock the allocator's error string and do not depend on the band's position.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, on macOS with workspace isolation on, launch `harness opencode` in a workspaced tab repeatedly. Expected: the opencode TUI always starts. Before the fix, roughly 1 launch in 64 exits with `Transport: EPERM: Was there a typo in the url or port?`. A reproducible stand-in: inside a confined workspaced shell, listen on a loopback port in 65280–65535 and connect to it. That now succeeds, and the same connection to a port in 32512–32767 is refused.
