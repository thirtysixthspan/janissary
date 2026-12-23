# fix(deps): update vite, parse5, and semver to resolve npm audit findings

**Complexity: 4/10** — ~160 added lines, nearly all generated lockfile entries, 2 files, 5 requirements (p=4.92)

## Goal

A full `npm audit` reports three vulnerable development dependencies: critical `vite` (GHSA-p4f5-76q4-ffq7, code execution through a network-exposed dev server), high `parse5` (GHSA-wp8c-jm64-5g84, a crash on malformed input), and moderate `semver` (GHSA-rfgr-cjwv-66j6, slow range parsing). Move every installed copy to a fixed release so the full audit is clean. None of the three ships in the production install, and nothing a user sees changes.

## Requirements

1. `npm audit` reports no vulnerabilities, development dependencies included. From the request: "fix these as well".
2. Every `vite` entry in `package-lock.json` is at least 8.3.7, and every `rolldown` entry is at least 1.2.17, where the vulnerable code lives. From the advisory: "Vite 8.3.7 and Vite 8.2.5 relies on the fix in Rolldown 1.2.17".
3. Every `parse5` entry is at least 8.1.1. From the advisory: "parse5 7.0.0 before 8.1.1".
4. Every `semver` entry is at least the fixed release of its own major line, 6.3.2 or 7.8.6. From the advisory's fixed-versions table.
5. No package moves except these three and the dependencies of `vite` and `parse5` that their new versions require or resolve, such as `rolldown`, `postcss`, and `entities`.

## Design decisions

- **Target `vite` 8.3.8.** It is the newest patch of the installed minor line and has been published for six weeks. 8.4.5 is also fixed, but it was published the day before this plan and moves the bundler from Rolldown 1.2 to 1.5. That upgrade deserves its own change.
- **Record `vite` as an exact version.** `.npmrc` sets `save-exact=true` so that a dependency "cannot drift onto a new release without an explicit commit".
- **Update `parse5` and `semver` in the lockfile only.** Both are transitive, and their parents' ranges already admit the fixed releases (see Assumptions 2 and 3).
- **Test the locked versions, not the exploits.** Janissary doesn't call these packages with untrusted input, so payload tests would exercise only the dependencies.

## Preserved behavior

1. The jsdom client tests still parse and sanitize HTML the same way. A regression would let active markup from agent output reach the transcript unnoticed. Pinned by `web/src/shared/transcript/markdown.test.ts` — `strips inline event handlers from img tags`.

## Assumptions

1. `vite` is a direct development dependency, `package.json:171` (`"vite"`), used by `build:web`, `dev:web`, Vitest, and VitePress. `dev:web` runs without `--host`, and `web/vite.config.ts` sets no `server.host`, so the dev server isn't exposed to the network by default.
2. `parse5` is locked once, at `package-lock.json:8117` (`"node_modules/parse5"`), and required only by `jsdom`.
3. `semver` is locked three times: 7.8.5 at `package-lock.json:8716` (`"node_modules/semver"`), and 6.3.1 under `@babel/core` and `@babel/helper-compilation-targets`.
4. `agent-lint/package-lock.json` already holds fixed releases, `semver` 7.8.6 and `vite` 8.4.2.

## Existing functionality

1. `src/dependency-versions.test.ts:27` (`expectAtLeast`) asserts a minimum version for every lockfile entry of a package and fails when the package is absent.

## Implementation steps

1. In `src/dependency-versions.test.ts`, add cases for `vite` with `rolldown`, `parse5`, and `semver`, and rename the suite to cover all installed dependencies. The `semver` case compares each entry with the fixed release of its own major line. Confirm the new cases fail on the old lockfile.
2. Resolve the lockfile without installing, run `check-malicious-package` on every package that moved, then install. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/dependency-versions.test.ts` — three new cases for Requirements 2, 3, and 4. Each fails on the old lockfile.
- The full server and client suites, because Vitest runs on `vite` and the client tests run on `jsdom`.

## Out of scope

- `vite` 8.4 and Rolldown 1.5.
- Updates to `agent-lint/`, `vitest`, `vitepress`, `jsdom`, or the ESLint packages.
- Specs, help, and user documentation. No described behavior changes.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and so does `npm test`.
2. `npm audit` reports `found 0 vulnerabilities`. A named advisory means a vulnerable copy remains.
3. `npm run build:web` and `npm run docs:build` succeed, and each tab plugin still gets its own chunk. A missing chunk means the bundler update changed how plugins load.
