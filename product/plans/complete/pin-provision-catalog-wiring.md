# test(remote): pin the provision frame's catalog wiring

**Complexity: 1/10** — test-only assertion, 0 production lines added, 0 production files edited, 1 requirement, 1 scenario (p=2.32)

## Goal

Pin the catalog wiring on the opening provision frame sent during a remote-root handshake, so a later edit that drops or replaces the models snapshot in the entry factory fails a test instead of silently provisioning the far side with a missing or wrong model list. The builder and codec already carry the catalog in isolation; this change closes the gap between the launching managers' snapshot and the frame actually sent.

## Requirements

1. Driving the root harness handshake in `src/remote/manager.test.ts` sends a provision frame whose `catalog` equals the root harness's fixed snapshot value `{ claude: [{ id: 'fixture-model' }] }`, beside the existing origin and depth assertions in the remote-root settling describe block.

## Design decisions

- Add the assertion in `src/remote/manager.test.ts` beside the existing provision origin and depth tests, not in the builder or protocol suites, because only this harness drives the real entry-factory handshake path.
- Parse the sent frame the way the attach tests in the same file parse theirs (JSON.parse over the transport `write` calls), so the assertion proves the entry factory passes its managers snapshot through rather than merely proving the builder adds a catalog it was handed.
- Keep production code unchanged unless the new assertion exposes a defect, in which case fix that defect in the same pass and re-verify.

## Preserved behavior

1. The opening-frame builder must keep putting the handed catalog on a provision frame and no catalog on an attach frame; regression: a provision built without the catalog. Representative existing test: `builds a provision carrying the catalog with its tokens, identity, origin and depth` in `src/remote/opening-frame.test.ts`.
2. The provision catalog and `models-catalog` frame must keep round-tripping through the codec, and malformed catalogs must keep being rejected; regression: a catalog that encodes but does not decode, or a malformed one that is admitted. Representative existing test: `round-trips a provision catalog and a models-catalog frame` in `src/remote/protocol.test.ts`.
3. The exact attach-frame assertions must keep passing with no catalog on attach; regression: a catalog leaking onto the attach frame. Representative existing test: `sends attach carrying the recorded session id, and never provision` in `src/remote/manager.test.ts`.
4. The handshake fixtures in `src/remote/attach.test.ts` and `src/sessions/harness-roundtrip.test.ts` must keep passing untouched; regression: a handshake that no longer provisions or attaches. Representative existing test: the provision case in `src/sessions/harness-roundtrip.test.ts`.

## Assumptions

1. `src/remote/entry-factory.ts:106` — the `onAttached` handler calls `openingFrame({ ..., origin: provisionOrigin(managers), catalog: managers.models.snapshot() })`, so the entry factory is the wiring under test.
2. `src/remote/opening-frame.ts:25` — the provision branch spreads `...(depth !== undefined && { depth }), catalog`, so a handed catalog reaches the wire on provision only.
3. `src/remote/manager.test.ts:895` — `rootHarness` stubs `models: { snapshot: () => ({ claude: [{ id: 'fixture-model' }] }) }`, giving the fixed snapshot value the assertion expects.
4. `src/remote/manager.test.ts:791` — the neighboring SQL-request test already parses sent frames with `JSON.parse` over `h.write.mock.calls`, the pattern the attach tests use for sent opening frames.

## Existing functionality

1. `src/remote/manager.test.ts:884` — `rootHarness(origin, options)` drives a fresh launch through `RemoteManager.create` with a captured transport; reuse it unchanged for the new case.
2. `src/remote/manager.test.ts:917` — the origin test at line 917 and the depth test at line 934 in the `RemoteManager — settling the remote root` block show the handshake drive (`h.transport().onData(\`${encodeHandshake()}\\n\`)`) the new case follows.
3. `src/remote/manager.test.ts:713` — the attach tests parse sent frames via `h.write.mock.calls.map(([data]: [string]) => JSON.parse(String(data).trim()) ...)`; reuse that parsing for the provision frame.

## Implementation steps

Add one test case in the `RemoteManager — settling the remote root` describe block in `src/remote/manager.test.ts`, beside the origin and depth provision tests: drive `rootHarness(undefined)` through `encodeHandshake()`, parse the transport `write` calls as the attach tests do, and expect the single sent provision frame's `catalog` to equal the root harness's fixed snapshot `{ claude: [{ id: 'fixture-model' }] }`. Build command for this step: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` per the repository guide). If the assertion fails against current production code, treat that as the exposed defect: fix the wiring in `src/remote/entry-factory.ts` (or the builder) minimally in the same pass and re-run the diff check before proceeding; otherwise production code stays unchanged.

## Tests

- `src/remote/manager.test.ts`, in `RemoteManager — settling the remote root`: new case `sends the models snapshot on provision` covering Requirement 1 — input is the root harness handshake, expected result is a provision frame whose `catalog` equals `{ claude: [{ id: 'fixture-model' }] }`. This fails if the entry factory stops passing `managers.models.snapshot()` (or passes a different value) into the opening frame.
- Preserved behavior is covered by the existing tests named above, which must keep passing untouched.

## Out of scope

- Any production change, unless the new assertion exposes a defect in the current wiring.
- A separate assertion for a future caller that builds a provision frame by another path.
- Spec, help, and documentation changes: the pin changes no user-visible behavior, so no spec or help page is updated.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) and confirm lint, typecheck, and the related tests are green, including the untouched builder, codec, attach-frame, and harness-roundtrip suites. As a concrete manual check, temporarily dropping the catalog argument at the entry-factory call site must make the new case fail, and restoring it must make it pass again; the settled state ships with production code unchanged unless that check exposes a real defect.
