# Report the web server tab's Open in page tab and Open in browser outcome in notifications

**Complexity: 3/10** — 5 requirements and 6 test scenarios on ~12 added lines in one file (p=4.43)

## Goal

The web server tab's **Open in page tab** and **Open in browser** buttons run the application's own `open page <url>` and `open external <url>` from the server tab. Any note the command produces, such as `No browser available. The address is …` or `open: invalid URL "…"`, lands in the server tab's own transcript, which its terminal body never renders, and the client ignores the intent's `{ opened }` answer. A failed open therefore shows nothing anywhere: on a machine with no default browser, or for a remote server whose URL host came out empty, the click does nothing visible. Post the command's outcome to the notifications feed so the user can see why an open failed and learn the fallback address.

## Requirements

1. When an open button's command produces output, that text is posted to the notifications feed, linked to the server tab. ("post a string `result.result` or a non-empty `result.output` with `capabilities.notifyUser(<text>, { tab: payload.instanceKey })`")
2. When the command answers a string result, that result is posted in place of its output. ("read the dispatch result the way `dispatchMessage` in `src/plugins/hosts/activate.ts` does")
3. When the command was not dispatched at all and produced no output, `Could not open <url>.` is posted, linked to the server tab. ("post `Could not open <url>.` when `result.dispatched` is false")
4. A dispatched command that produced no output posts nothing, so a page tab that opens is its own confirmation. (hosts precedent: `dispatchMessage` returns `undefined`)
5. The intent still answers `{ opened: <dispatched> }`. ("Keep the intent's `{ opened }` return value unchanged")

## Design decisions

- Mirror the hosts plugin's `dispatchMessage` precedence (string result, then output, then the not-dispatched line) in a serve-local helper in `src/plugins/serve/intents.ts`, rather than sharing one across plugins: the fallback wording differs and the helper is four lines. See [Assumption 2](#assumptions).
- Post through `capabilities.notifyUser`, which the serve manifest already grants, so `src/plugins/serve/manifest.ts` does not change. See [Assumption 3](#assumptions).
- Leave the client's `fire` in `web/src/plugins/serve/ServeTabMeta.tsx` unchanged; the server owns and reports the outcome (architecture principle 1).
- A successful system-browser open now also posts `Opening <host> in your browser…`, the page plugin's own confirmation; the hosts plugin accepts the same for its dispatched opens.

## Preserved behavior

1. The page-tab and system-browser buttons still run `open page <url>` and `open external <url>` and answer `{ opened: true }`; regression: the dispatched line or answer changes. Pinned by `serve intents › runs the open command for the page tab and the system browser` in `src/plugins/serve/activate.test.ts`.
2. Before the port is known an open button runs nothing and answers `{ opened: false }`; regression: a command or a notification for a URL-less tab. Pinned by `serve intents › opens nothing before the port is known` in `src/plugins/serve/activate.test.ts`.
3. The stop notice is still posted once. Pinned by `serve intents › posts the stop notice once the server is no longer running, and only once` in `src/plugins/serve/activate.test.ts`.

## Assumptions

1. `src/plugins/serve/intents.ts:24` — `const result = await capabilities.dispatchLineWithOutput(\`open ${presentation} ${url}\`);` then `return { opened: result.dispatched };` discards the output.
2. `src/plugins/hosts/activate.ts:135` — `function dispatchMessage(name: string, result: DispatchResult)` returns a non-empty string `result.result`, else a non-empty `result.output`, else `Could not open host "${name}".` when not dispatched.
3. `src/plugins/serve/manifest.ts` lists `notifyUser` among the serve plugin's capabilities; `reportStopped` in `src/plugins/serve/intents.ts:13` already calls `capabilities.notifyUser(..., { tab: payload.instanceKey })`.
4. `src/plugins/page/activate.ts:43` and `:51` note `open: invalid URL "${target}"`; `:53` notes `Opening ${page.domain} in your browser…` or `No browser available. The address is ${page.url}`.
5. `src/plugins/api.ts:346` — `dispatchLineWithOutput(line: string): Promise<{ dispatched: boolean; output: string; coreResponse?: boolean; result?: unknown }>`.

## Existing functionality

1. `dispatchMessage` and its use in `openRow`, `src/plugins/hosts/activate.ts:135` and `:155`, is the precedent to mirror.
2. `reportStopped`, `src/plugins/serve/intents.ts:10`, is the existing serve notification linked to the server tab.

## Implementation steps

1. In `src/plugins/serve/intents.ts`, add a small helper beside `openUrl` that turns the dispatch result and the URL into the message to post or nothing, with the precedence of Requirements 1–4. In `openUrl`, post that message with `capabilities.notifyUser(message, { tab: payload.instanceKey })` when there is one, and keep returning `{ opened: result.dispatched }`. Update the comment above `openUrl` to say the outcome goes to notifications. Example: with no default browser, clicking **Open in browser** posts `No browser available. The address is http://localhost:8080` in the notifications feed. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below to `src/plugins/serve/activate.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add one sentence to `product/specs/serve-web.md` § Metadata row saying that when either open button cannot open the URL, the reason is posted to the notifications feed. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/plugins/serve/activate.test.ts` › `serve intents`, letting the `intent` helper take a dispatch result for the fake `dispatchLineWithOutput`:

1. A dispatched command with output `No browser available. The address is http://localhost:8080` posts that text with `{ tab: 'serve-1' }` and still answers `{ opened: true }`.
2. A command that was not dispatched and produced no output posts `Could not open http://localhost:8080.` with `{ tab: 'serve-1' }` and answers `{ opened: false }`.
3. A string `result` is posted in place of the output.
4. A dispatched command with no output posts nothing.

The existing `runs the open command for the page tab and the system browser` and `opens nothing before the port is known` tests keep passing unchanged.

## Out of scope

- Client changes to `ServeTabMeta.tsx`; the client keeps ignoring the intent's answer.
- Rendering the server tab's own transcript lines.
- Handling a rejected `dispatchLineWithOutput` promise, which the hosts precedent does not handle either.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`). Manually: in a server tab with a known port on a machine with no default browser, click **Open in browser** and see `No browser available. The address is http://localhost:<port>` in the notifications feed.
