# build(deps): update playwright to 1.66.1

**Complexity: 2/10** — ~8 added lines, 3 files, 6 requirements, 1 scenario (p=4.28)

## Goal

Move the locked `playwright` and `playwright-core` from 1.61.1 to 1.66.1 as a change of their own. The demo video plan in `product/plans/ready/demo-videos-from-prose-script.md` needs the `page.screencast.showActions` styling that arrived in 1.64, and it must not settle on 1.65, which can drop screencast frames. The `browser` command, the attached browser behind `-b` tabs, the end-to-end drivers and the screenshot capture must keep working.

## Requirements

1. `package-lock.json` records `playwright` and `playwright-core` at 1.66.1, and a test fails if either falls below it. From the issue: "Upgrade Playwright from 1.61.1 to 1.66.1 or later".
2. The declared range in `package.json` stays `^1.50.0`. From the issue: "only `package-lock.json` needs to change, along with any code the upgrade breaks".
3. No other package changes version in the lockfile. `fsevents@2.3.2` goes away because only `playwright` 1.61.1 depended on it. From the issue: "as its own change".
4. The typecheck, lint and test runs that passed before the update pass after it. From the update task: "green before you start and green again after you finish".
5. The sandbox spec and the code comments that say Playwright publishes its private WebSocket path say which releases do that, because 1.66.0 removed the route.
6. The install page says that a newer Playwright needs its own Chromium and a restart. From the issue: "Each installation needs the new package, its matching Chromium from `npm run playwright:install-chromium` and a restart".

## Design decisions

- **Target 1.66.1.** It is the newest release in the declared range, and the malicious-package check passes for both packages.
- **Change no production behavior.** The calls Janissary makes were compared between the two releases (see Assumptions), and none needs a code change.
- **Keep the browser port band denied.** 1.66 no longer answers `GET /json` with the private path, but the declared range still admits releases that do, and the guard has to stay the only route to a browser. Only the wording changes.
- **Guard the version with the existing lockfile test.** A floor on both packages stops a later lockfile change from going back to 1.65 or 1.61.

## Preserved behavior

1. The browser server still binds the loopback address the guard dials. A regression would leave a `-b` tab with a browser it can't reach. Pinned by `src/browser/e2e-child.test.ts`: `binds the address the guard dials rather than leaving the name to the resolver`.
2. The guard still ends a session that navigates to a `file:` URL. A regression would let a confined agent read the home directory. Pinned by `src/browser/e2e-guard.test.ts`: `ends the session on a navigation to a file: URL and destroys the upstream connection`.
3. The Playwright client path still resolves for the harness environment. A regression would leave an agent with no client. Pinned by `src/browser/playwright-paths.test.ts`: `resolves playwright-core separately from playwright`.
4. The screenshot capture still clips to the visible element. A regression would save the wrong region. Pinned by `scripts/docs-screenshots/capture.test.mjs`: `clips to the visible match when a hidden tab carries the same target first`.

## Assumptions

1. `package.json:131` declares `"playwright": "^1.50.0"`, which admits 1.66.1.
2. The only `waitForFunction` call is `scripts/docs-screenshots/capture.mjs:22` (`await page.waitForFunction(`). Its predicate returns a boolean and no promise, so the 1.66 change to awaited predicates doesn't affect it.
3. 1.66 checks the `Host` header of a browser server connection. A server bound to `127.0.0.1` accepts that name by default, and `src/browser/e2e-loopback.ts:13` (`E2E_LOOPBACK_HOST = '127.0.0.1'`) is the name the guard dials.
4. 1.66.1 still gives the browser object a `browser@` guid, which `src/browser/e2e-frame-filter.ts:95` (`BROWSER_GUID_PREFIX = 'browser@'`) matches.
5. The browser server in 1.65.2 answers `GET /json` with its WebSocket path. The one in 1.66.0 doesn't have that route.

## Existing functionality

1. `src/dependency-versions.test.ts:26` (`expectAtLeast`) asserts a minimum version for every lockfile entry of a package and fails when the package is absent.

## Implementation steps

1. In `src/dependency-versions.test.ts`, add a case with a 1.66.1 minimum for both packages, next to the existing cases. Confirm it fails against 1.61.1.
2. Run the malicious-package check, then `npm update playwright --ignore-scripts`. Confirm that only the entries in Requirement 3 moved, then run `$janissary/scripts/run.mjs check-diff`.
3. In the comments of `src/browser/e2e-child.ts` and `src/sandbox/browser/ports.ts`, say that Playwright releases before 1.66 serve the path. Make the same correction in `product/specs/sandbox.md`. Run `$janissary/scripts/run.mjs check-diff`.
4. In `documentation/user-documentation/getting-started/install.md`, which says to install Chromium once, add that an update with a newer Playwright needs the command run again.

## Tests

- `src/dependency-versions.test.ts`: new case for Requirement 1. It fails on 1.61.1.
- `src/browser/`, `src/sandbox/`, `scripts/docs-screenshots/` and `scripts/e2e/`: existing tests, unchanged, for the preserved behavior.

## Out of scope

- The demo video feature, and any use of `page.screencast`.
- Raising the range in `package.json`.
- Installing the matching Chromium. Each installation does that with `npm run playwright:install-chromium`.
- Help pages. No behavior they describe changes.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and so do the full typecheck, lint and test runs.
2. `npm ls playwright playwright-core` shows only 1.66.1.
3. With the updated package, start a Playwright server on `127.0.0.1` and connect the updated client through the guard. The server should accept the connection, and `GET /json` on its port should not name the WebSocket path. A 403, or a session the guard closes, means the two no longer work together.
4. On a host with the matching Chromium, open a page with the `browser` command, connect from a `-b` tab, and run `./scripts/run.mjs docs-screenshots`. A sandboxed workspace can't launch the new Chromium, so this check belongs to the user.
