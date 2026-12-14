# fix(deps): resolve npm audit --omit=dev vulnerabilities

**Complexity: 2/10** — 4 manifest lines changed, 1 production file edited, 7 requirements, 4 new/updated floor tests (p=4.28)

## Goal

`npm audit --omit=dev` on master reports 4 vulnerabilities in production dependencies: critical `cross-spawn` (7.0.6 installed, advisories GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f), high `dompurify` (3.4.17, GHSA-qm7q-q8h9-jg8q and GHSA-hrxw-jjj6-2g2j), high `ws` (8.21.2, GHSA-37g9-w4hg-h9qr), and low `minimatch` (11.0.8, GHSA-3924-r96c-gp9w). Move every installed copy of these four packages to a fixed release within its existing major line so the production audit is clean, with no user-visible behavior change.

## Requirements

1. `npm audit --omit=dev` reports no vulnerabilities for the root package.
2. Every `dompurify` entry in `package-lock.json` is at least 3.5.0.
3. Every `minimatch` entry in `package-lock.json` is at least 11.0.10, the first release outside the GHSA-3924-r96c-gp9w range (11.0.6–11.0.9), including the copies pulled in by ESLint and its plugins through the root override.
4. Every `ws` entry in `package-lock.json` is at least 8.23.0.
5. Every `cross-spawn` entry in `package-lock.json` is at least 7.1.1, the first release outside the GHSA-w3gc-668g-rf8f range (<7.1.1); 7.1.2 is the newest 7.x release.
6. Each target version passes `./scripts/run.mjs check-malicious-package <pkg>@<version>` with exit 0 before any install writes `node_modules/`.
7. The lockfile diff moves only these four packages (plus the root-package range mirror); no other package version changes and no new package or install script appears.

## Design decisions

- **Target the newest release in each existing major line:** `dompurify@3.5.1`, `minimatch@11.0.13`, `ws@8.23.2`, `cross-spawn@7.1.2`. Each is the latest release `npm view` reports in its line and each already satisfies the ranges its dependents declare (`^3.4.11`, `^11.0.8` via the override, `^8.18.0`, and the ACP packages' `^7.0.6`/`^7.0.5` for cross-spawn), so no dependent has to move. A dry-run `npm update` of the four names changes exactly these four packages.
- **Raise the direct-dependency floors in `package.json` to the fixed versions, keeping caret ranges:** `dompurify` `^3.5.1`, `minimatch` `^11.0.13` in both `dependencies` and `overrides`, and `ws` `^8.23.2`. The current floors (`^3.4.11`, `^11.0.8`, `^8.18.0`) admit the vulnerable releases on a fresh resolution; raising the floor makes the safe minimum a property of the manifest, matching the existing `overrides` precedent for `keyv`, `flat-cache`, and `file-entry-cache`.
- **Leave `cross-spawn` to the lockfile only.** It is transitive (via `@modelcontextprotocol/sdk` and the ACP packages), not a direct dependency, and its parents' `^7.0.x` ranges already admit 7.1.2; an override would be churn with no new guarantee once the lockfile pins 7.1.2 and the version-floor test guards it.
- **No source changes.** The public APIs this app calls are unchanged across these releases: `DOMPurify.sanitize` in `web/src/shared/transcript/markdown.ts:23` is called with no options, so the SAFE_FOR_TEMPLATES reassembly path in the two dompurify advisories is not exercised by this app; `WebSocketServer`/`WebSocket` from `ws` in `src/index.ts:2`; `Minimatch` and `braceExpand` from `minimatch` in `src/file-glob/match.ts:1` and `src/file-glob/pattern-limits.ts:1`. The existing behavior tests are the proof that nothing observable moved.
- **Guard the floors with lockfile tests, not payload tests.** The dompurify advisories need a browser reparse of sanitized output under SAFE_FOR_TEMPLATES, which this app never enables, and the cross-spawn advisories are Windows spawning paths in a transitive dependency this app does not call directly on this platform. A lockfile floor test fails on today's tree and passes on the fixed tree for all four packages, which is the regression that matters here.

## Preserved behavior

1. Rendered Markdown still strips `<script>` tags, `onerror` handlers, and `javascript:` URLs, and still preserves safe Markdown (headings, bold, links); a regression would let active markup from agent output reach the transcript. Pinned by `web/src/shared/transcript/markdown.test.ts` — `strips inline event handlers from img tags` and `preserves safe markdown (headings, bold, links)`.
2. `file glob` matching keeps its wildcards, brace alternation, case sensitivity, dot-name handling, literal extglobs, and the complexity and `..` refusals; a regression would change which paths the command lists. Pinned by `src/file-glob/match.test.ts` — `matches ** across zero or more directory segments` and `matches case-sensitively on every host`.
3. The WebSocket server still accepts a token-gated client, streams transcript state, and drops invalid RPC envelopes without killing the socket; a regression would break the browser client. Pinned by `src/index.test.ts` — `accepts a token-gated client and streams transcript state` and `drops invalid RPC envelopes without making the socket unusable`.

## Assumptions

1. The installed `dompurify` is 3.4.17 under `"dompurify": "^3.4.11"` at `package.json:125`, and the advisory ranges are `<3.4.18` and `<3.5.0`, so 3.5.0 is the floor.
2. The installed `minimatch` is 11.0.8 under `"minimatch": "^11.0.8"` at `package.json:94` (the `overrides` entry) and `package.json:127` (the direct dependency), and the advisory range is `>=11.0.6 <=11.0.9`, so 11.0.10 is the floor.
3. The installed `ws` is 8.21.2 under `"ws": "^8.18.0"` at `package.json:131`, and the advisory range is `>=8.0.0 <8.23.0`, so 8.23.0 is the floor.
4. The installed `cross-spawn` is 7.0.6, transitive only, declared as `"cross-spawn": "^7.0.6"` by `@agentclientprotocol/codex-acp` and deduped through `@modelcontextprotocol/sdk` in `package-lock.json`; the widest advisory range is `>=7.0.0 <7.1.1`, so 7.1.1 is the floor and 7.1.2 is the newest 7.x.
5. The supply-chain gate accepts all four targets: `check-malicious-package dompurify@3.5.1 minimatch@11.0.13 ws@8.23.2 cross-spawn@7.1.2` exits 0 during reconnaissance, before any install.

## Existing functionality

1. Lockfile floor test precedent: `src/file-glob/minimatch-version.test.ts:9` (`MINIMUM_SAFE_VERSION`) reads the root `package-lock.json` and asserts every minimatch entry is at least a safe version; this plan raises that floor and adds the same shape of guard for the other three packages.
2. Manifest floor precedent: the `overrides` block at `package.json:87` already pulls transitive copies of `keyv`, `flat-cache`, and `file-entry-cache` to fixed versions; the minimatch override is raised the same way.
3. Sanitizer behavior tests: `web/src/shared/transcript/markdown.test.ts:35` onward exercise the real `marked` + `DOMPurify` pipeline and must keep passing unchanged.
4. Package-update gate: `./scripts/run.mjs check-malicious-package` (run before touching `node_modules/`, per `AGENTS.md` package-updates policy).

## Implementation steps

1. **Gate the targets.** Run `./scripts/run.mjs check-malicious-package dompurify@3.5.1 minimatch@11.0.13 ws@8.23.2 cross-spawn@7.1.2`; proceed only on exit 0. Then run `$janissary/scripts/run.mjs check-diff` to confirm the still-clean tree is green before changing versions (the `npm --silent run check:diff -- --quiet` form is the same check).
2. **`package.json`.** Raise the three direct floors and the minimatch override: `dompurify` to `^3.5.1`, `ws` to `^8.23.2`, `dependencies.minimatch` and `overrides.minimatch` to `^11.0.13`. No other manifest changes. Run `$janissary/scripts/run.mjs check-diff`.
3. **Re-resolve the lockfile.** Run `npm install --ignore-scripts`, then `npm rebuild esbuild node-pty unrs-resolver` and the `spawn-helper` chmod from the workspace playbook. Confirm `npm ls dompurify minimatch ws cross-spawn` shows 3.5.1, a single deduped 11.0.13, 8.23.2, and 7.1.2, and that `git diff package-lock.json` touches only these four packages plus the root range mirror. Run `$janissary/scripts/run.mjs check-diff`.
4. **Tests.** Update `src/file-glob/minimatch-version.test.ts` (floor 11.0.1 → 11.0.10, description names GHSA-3924-r96c-gp9w) and add `src/dependency-versions.test.ts` asserting every lockfile entry for `dompurify` is at least 3.5.0, every `ws` entry at least 8.23.0, and every `cross-spawn` entry at least 7.1.1, failing rather than passing vacuously when a package is absent. Run `$janissary/scripts/run.mjs check-diff`.
5. **Verify the audit.** Run `npm audit --omit=dev`; it must exit 0 with no vulnerabilities. Run `$janissary/scripts/run.mjs check-diff` once more.

## Tests

- `src/file-glob/minimatch-version.test.ts` — updated: every lockfile minimatch entry is at least 11.0.10. On today's lockfile (11.0.8) this assertion fails, which is the regression being fixed.
- `src/dependency-versions.test.ts` — new: every lockfile `dompurify` entry is at least 3.5.0, every `ws` entry at least 8.23.0, and every `cross-spawn` entry at least 7.1.1; a lockfile missing any of the three fails rather than passing vacuously. On today's lockfile all three assertions fail.
- `web/src/shared/transcript/markdown.test.ts` — existing, unchanged: the sanitize cases pin the preserved Markdown behavior under dompurify 3.5.1.
- `src/file-glob/match.test.ts` and `src/file-glob/pattern-limits.test.ts` — existing, unchanged: glob matching and pattern caps under minimatch 11.0.13.
- `src/index.test.ts` — existing, unchanged: WebSocket client acceptance and RPC envelope handling under ws 8.23.2.
- No new behavior tests for cross-spawn payloads: it is a transitive Windows spawning dependency with no direct call site in this app, so the lockfile floor plus a clean audit is its guard (see Design decisions).

## Out of scope

- **Dev-only audit findings.** The issue names `npm audit --omit=dev`; devDependency advisories, if any appear in a full audit, are not part of this fix.
- **`agent-lint/`'s separate lockfile.** It installs separately and is not covered by the root `npm audit --omit=dev`; its lockfile already resolves newer copies.
- **Major-version upgrades** of any of the four packages (e.g. `cross-spawn` 8.x, which no dependent declares) and updates to any other package, however outdated.
- **Source, spec, help, and documentation changes.** No user-visible behavior changes; `product/specs/markdown-rendering.md` already states that agent Markdown is sanitized with DOMPurify before insertion, which remains exactly true.

## Verification

1. `$janissary/scripts/run.mjs check-diff` — lint, typecheck, and the affected server and web tests pass (equivalently `npm --silent run check:diff -- --quiet`).
2. Manual: `npm audit --omit=dev` exits 0 and reports `found 0 vulnerabilities`; `npm ls dompurify minimatch ws cross-spawn` shows 3.5.1, 11.0.13 (deduped), 8.23.2, and 7.1.2. A vulnerable floor left behind shows up as a named advisory in the audit output and as a failing lockfile-floor test.
