# Patch WebSocket denial of service in ws
**Complexity: 2/10** — 2 dependency files, 2 security requirements and 4 compatibility checks (p=3.81)

## Goal

Keep the session responsive while the server processes WebSocket traffic. The audit reports both high-severity advisories against the installed ws 8.23.2.

## Requirements

1. Address “DoS via unaborted decompression after payload limit exceeded” by stopping decompression at the configured limit when compression is enabled. [GHSA-8862-65x6-997w](https://github.com/advisories/GHSA-8862-65x6-997w)
2. Address “DoS via event loop blocking when parsing WebSocket frames” by using the patched parser for frames received in many small chunks. [GHSA-25qv-j4h4-x525](https://github.com/advisories/GHSA-25qv-j4h4-x525)

## Design decisions

- Raise the minimum ws version to 8.23.4, the first 8.x release that fixes both advisories. This protects fresh installs as well as installs from the lockfile.
- Update ws directly because the full audit also reports unrelated packages.

## Preserved behavior

1. A valid token still opens a session and delivers state. Losing the initial snapshot would fail “accepts a token-gated client and streams transcript state”.
2. Invalid tokens still fail the upgrade. An unauthorized connection would fail “rejects a connection with a bad token”.
3. Invalid envelopes leave the connection usable. Closing it would fail “drops invalid RPC envelopes without making the socket unusable”.
4. The browser guard still bridges the published path. Losing the relay would fail “accepts a client on the published path and bridges it to the browser”.

## Assumptions

1. package.json:132 declares “ws” as a direct production dependency.
2. package-lock.json:9918 contains a single “node_modules/ws” entry.

## Existing functionality

1. src/index.ts:91 uses “WebSocketServer” for RPC upgrades with the default compression setting.
2. src/browser/e2e/guard.ts:155 uses “WebSocketServer” for the browser bridge.

## Implementation steps

1. Install ws 8.23.4 with npm, updating package.json and package-lock.json. Confirm the audit clears both ws findings. Run `$janissary/scripts/run.mjs check-diff`.
2. Record how the server handles frames arriving in chunks in product/specs/websocket-rpc.md. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Run src/index.test.ts and src/browser/e2e/guard.test.ts before and after the update to check the four preserved behaviors. Verify the security fixes against the published versions and npm audit. The upstream patch changes transport internals.

## Out of scope

Other packages and changes to the RPC protocol or compression settings.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, `npm ls ws` and `npm audit`. Expect a single ws 8.23.4 and neither advisory. An older copy or either advisory indicates an incomplete update.
