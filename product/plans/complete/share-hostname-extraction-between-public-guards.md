# Share hostname extraction between the public destination guard and its guarded transport

**Complexity: 4/10** — ~8 added production lines across 2 existing files, 10 requirements and 4 helper test scenarios, with one new module and one function (p=4.84).

## Goal

The MCP public-fetch guard parses the URL host twice: once in the initial destination check and again in the transport that pins the connection. Both copies of `hostOf` strip IPv6 brackets identically today, but they are separate definitions of a security-critical value. Put one exported `urlHost(url: URL): string` beside them so a later edit cannot make the initial check validate one host while the connection-time guard validates another. This is a behaviour-preserving refactor: no fetch decision, refusal text, TLS hostname, or socket address changes.

## Requirements

1. “Add one exported hostname helper, for example urlHost(url: URL): string, in a small new module under src/web/fetch” — the new module exports `urlHost` with a `URL` parameter and a `string` return.
2. “replace the identical private hostOf functions in src/web/fetch/public-destination.ts ... with calls to it” — `public-destination.ts` defines no private `hostOf` and obtains the host through `urlHost`.
3. “replace the identical private hostOf functions in ... src/web/fetch/public-transport.ts with calls to it” — `public-transport.ts` defines no private `hostOf` and obtains the host through `urlHost`.
4. “covering an ordinary hostname” — `urlHost` returns the plain hostname of an ordinary HTTP URL.
5. “an uppercase hostname” — `urlHost` returns the URL-normalized hostname for a URL typed with uppercase letters.
6. “a bracketed IPv6 literal” — `urlHost` returns the unbracketed IPv6 literal.
7. “a bracketed IPv4-mapped literal” — `urlHost` returns the unbracketed, URL-normalized mapped address.
8. “changes no fetch behavior” — the helper returns exactly what the removed extractor returned for every URL, so accepted and refused destinations, the TLS `servername`, and the address handed to guarded lookup stay the same.
9. “rerun the existing public-addresses, public-destination, public-transport, public-registry, and local-rules suites untouched” — those five test files remain byte-for-byte unchanged and keep passing.
10. “keep that file's trailing-dot handling and HTTP-upgrade rule unchanged; leave that part out if it would widen the work” — `src/web/providers/local-rules.ts` is not edited.

## Design decisions

- Name the module `src/web/fetch/url-host.ts` and the export `urlHost`, the example the work item gives. It sits beside both consumers under `src/web/fetch`, so neither guard needs to reach into the provider layer for a fetch-facing helper.
- Copy the existing extraction verbatim: `url.hostname`, then drop the brackets when the value starts with `[`. No trailing-dot stripping, case folding, family check, or IP rewriting is added; the URL constructor already lowercases ASCII hostnames and canonicalizes a dotted IPv4-mapped literal to hexadecimal form before the helper sees it.
- Both consumers import from `./url-host.js`; relative imports in `src/` carry `.js` under NodeNext.
- Leave `src/web/providers/local-rules.ts` alone. Its inline extractor feeds a trailing-dot and IP-family rule that the guards do not have, so sharing it would widen a behaviour-preserving refactor into an upgrade-rule change.
- Write no comments in the new module; the helper's body is self-explanatory and the task allows none unless the plan specifies them.
- Update no spec or help page: no command, flag, key binding, refusal text, or user-visible fetch outcome changes, and the existing `web-fetch` spec already describes the unchanged behaviour.

## Preserved behavior

1. The destination check still resolves a plain hostname and accepts a destination whose answers are all public. It must not hand a bracketed host to the resolver or change which destinations are accepted. The existing test `accepts a hostname whose answers are all public` in `src/web/fetch/public-destination.test.ts` pins this.
2. The guarded transport still passes the unbracketed hostname to TLS and to connection lookup. It must not send brackets to `servername` or change how the socket is pinned to a validated address. The existing test `pins the socket to a validated address and keeps the hostname for TLS` in `src/web/fetch/public-transport.test.ts` pins this.
3. A typed local fetch still keeps `http:` for `localhost`, a `.localhost` name, a trailing-dot local name, a single label, and the listed private IP forms. It must not change the upgrade decision or edit `src/web/providers/local-rules.ts`. The existing test `keeps %s as http` in `src/web/providers/local-rules.test.ts` pins this.
4. The excluded-address policy still refuses an IPv4-mapped IPv6 literal by its IPv4 address. It must not change the excluded ranges or the mapped-address handling. The existing test `refuses an IPv4-mapped IPv6 literal by its IPv4 address` in `src/web/fetch/public-addresses.test.ts` pins this.
5. The guarded registry still substitutes the transport only for the `local` manifest and delegates every other member. It must not change which attempts are guarded or how a provider stays disabled across the endpoint. The existing test `substitutes the guarded transport only for the local manifest` in `src/web/fetch/public-registry.test.ts` pins this.

## Assumptions

1. The two extractors are identical today. `src/web/fetch/public-destination.ts:17`, `function hostOf(url: URL): string {` and `src/web/fetch/public-transport.ts:27`, `function hostOf(url: URL): string {` both read `const host = url.hostname;` and return `host.startsWith('[') ? host.slice(1, -1) : host;`.
2. URL normalization owns case and mapped-address spelling. A check of `new URL('http://EXAMPLE.com/page').hostname` yields `example.com`, and `new URL('http://[::ffff:127.0.0.1]/').hostname` yields `[::ffff:7f00:1]`; the helper reads the normalized value rather than the typed text.
3. The ordinary local provider's upgrade helper has extra policy. `src/web/providers/local-rules.ts:14`, `function keepsHttp(url: URL): boolean {`, strips a trailing dot and checks `PRIVATE_IPS`, neither of which the guard extractors do.
4. Both guards already import siblings with `.js`. `src/web/fetch/public-destination.ts:3`, `from './public-addresses.js';` and `src/web/fetch/public-transport.ts:12`, `from './public-addresses.js';`.
5. Test files are exempt from the line limit, so adding four cases to a new colocated test needs no extraction. `eslint.config.mjs:117`, `rules: { 'max-lines': 'off' },`.

## Existing functionality

1. `src/web/fetch/public-destination.ts:17`, `function hostOf(url: URL): string {`, is the extractor the initial destination check uses and the definition the new module replaces.
2. `src/web/fetch/public-transport.ts:27`, `function hostOf(url: URL): string {`, is the extractor the guarded transport uses and the second definition the new module replaces.
3. `src/web/fetch/public-addresses.ts:49`, `export function isExcludedAddress(address: string): boolean {`, is the address policy both guards consume; neither its table nor its predicate changes.
4. `src/web/fetch/public-addresses.test.ts:38`, `describe('isExcludedAddress',`, is the colocated server-test style the new helper test mirrors.

## Implementation steps

1. Add `src/web/fetch/url-host.ts` exporting `urlHost(url: URL): string` with the exact extraction both private helpers use: read `url.hostname` and drop surrounding brackets when it starts with `[`. No other logic and no comments. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. In `src/web/fetch/public-destination.ts`, import `urlHost` from `./url-host.js`, delete the private `hostOf`, and pass the URL to `urlHost` where the destination check reads the host. Leave the scheme check, credential check, resolver call, and address checks exactly as they are. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. In `src/web/fetch/public-transport.ts`, import `urlHost` from `./url-host.js`, delete the private `hostOf`, and replace both host reads with `urlHost` calls — the hostname given to guarded lookup and the hostname used for TLS. Leave the request forwarding, address validation, and redirect handling exactly as they are. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add `src/web/fetch/url-host.test.ts` with the four cases in Tests, importing `urlHost` from `./url-host.js` and using the plain `describe`/`expect`/`it` style of the neighbouring fetch tests. Build and verify with `$janissary/scripts/run.mjs check-diff`.
5. Run `$janissary/scripts/run.mjs check-diff` once more with every change in place, confirming the five named existing suites pass without any edit to their files.

Each checkpoint leaves the tree green; a failure stops implementation until fixed. The npm alias for the same command is `npm --silent run check:diff -- --quiet`.

## UI design

1. No new user-visible surface: no command, flag, key binding, output line, or refusal text changes.
2. A public MCP fetch still produces the same fetch result or the same `Web fetch: only public HTTP(S) URLs are allowed.` refusal as before.

## Tests

- `src/web/fetch/url-host.test.ts` (new): an ordinary hostname returns its plain host (requirement 4); a URL typed with uppercase letters returns the URL-normalized lowercase host (requirement 5); a bracketed IPv6 literal returns the host without brackets (requirement 6); a bracketed IPv4-mapped literal returns the unbracketed, URL-normalized mapped address (requirement 7).
- The four cases together pin requirement 8: the shared extraction produces the same host both guards previously computed.
- `src/web/fetch/public-addresses.test.ts`, `src/web/fetch/public-destination.test.ts`, `src/web/fetch/public-transport.test.ts`, `src/web/fetch/public-registry.test.ts`, and `src/web/providers/local-rules.test.ts` are rerun untouched, pinning requirements 9 and 10 and the behaviours listed in Preserved behavior.

## Out of scope

- Editing `src/web/providers/local-rules.ts`, its trailing-dot handling, or its HTTP-upgrade rule.
- Any change to the excluded-address table, the refusal text, request forwarding, redirect handling, cache boundary, or typed-fetch behaviour.
- Sharing the extractor with `src/web/providers/local.ts` or any other inline host parse.
- A PR description correction, a documentation edit, or a new command, flag, key binding, or spec section.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. It must be green with the five named suites untouched.

This refactor changes no application behaviour, so the manual check is reading-based. Read `src/web/fetch/url-host.ts`, `src/web/fetch/public-destination.ts`, and `src/web/fetch/public-transport.ts` and confirm: the new module contains one exported `urlHost` whose body reads `url.hostname` and strips brackets only; both guards import it from `./url-host.js`; neither file defines `hostOf`; and every host the destination check resolves or the transport hands to lookup and TLS passes through that one function. Then read `src/web/providers/local-rules.ts` and confirm it still contains its own `keepsHttp` with the trailing-dot check and unchanged `PRIVATE_IPS` rule. A second extractor left in either guard, an edited `local-rules.ts`, or a changed host value is a failure.
