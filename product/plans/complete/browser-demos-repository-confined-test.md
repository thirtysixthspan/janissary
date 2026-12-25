# Cover the confined browser for JANISSARY_DEMOS_REPOSITORY

**Complexity: 1/10** — test-only, 0 production lines or files, 3 requirements (p=2.96)

## Goal

Make the browser-spawn tests actually prove what the sandbox spec promises — the dedicated e2e browser receives no `JANISSARY_DEMOS_REPOSITORY` on any host — by adding the confined-host case the existing unconfined-only test's title already claims. This is a test-only repair of the recorded pull-request backlog entry; production behavior is already correct and already specified.

## Requirements

1. On a confined host (`sandboxAvailable()` true, `sandboxWorkspaces` on), with a valid `demos.repository` setting loaded and `JANISSARY_DEMOS_REPOSITORY: 'ambient/demo'` in the ambient environment, a browser spawn's returned environment has no `JANISSARY_DEMOS_REPOSITORY` property, and the spawn is the confined `sandbox-exec` wrapping, so the case proves the confined return was the one exercised. (backlog entry: the existing case calls `configureUnconfined()` only)
2. The existing unconfined case keeps passing unchanged in substance, with its title scoped to the host it exercises, mirroring the neighbouring credential cases ("hands a browser no credentials when the host cannot confine it" / "injects no credentials into a browser spawn"). (backlog entry: *Tests what its title claims*)
3. Each case restores the saved `getConfig().demos` value it replaces (in a `finally`), so no valid setting leaks into neighbouring exact-output cases. (existing save/restore pattern in the unconfined case)

## Design decisions

- Add a sibling confined case in `src/sandbox/browser/spawn.test.ts` rather than parametrizing the pair: the confined case must be gated `it.skipIf(!sandboxAvailable())` like every other confined case in the file, while the unconfined case runs everywhere, so one parametrized test cannot express both on a host without Seatbelt.
- The confined case asserts `result.command` is `'sandbox-exec'` in addition to the missing property, so a future change that silently stops confining (or a misconfigured default) cannot let the case pass against the unconfined return it was written to distinguish from.
- No production file changes: `browserSpawn` already builds one allowlisted environment before its confinement branch, and `BROWSER_ENV_ALLOW` already omits the variable. The plausible wrong implementation the backlog names — a confined return applying `withJanissaryHome` as `confinedHarnessSpawn` does — is what the new case exists to catch.
- No spec change: `product/specs/sandbox.md` already states, unqualified, that the dedicated test browser receives neither `root`/`workspace` nor this variable; the repair makes the tests meet the spec, not the other way round.

## Preserved behavior

1. An unconfined browser still receives no `JANISSARY_DEMOS_REPOSITORY` even with a valid setting and an ambient value. The regression to prevent: the unconfined return gains the variable via `withJanissaryHome` or the allowlist. Pinned by the retitled existing case `gives a browser no JANISSARY_DEMOS_REPOSITORY when the host cannot confine it` in `src/sandbox/browser/spawn.test.ts`.
2. Confined and unconfined browser spawns still receive no credentials (`injects no credentials into a browser spawn`, `hands a confined browser no provider keys either`, `hands a browser no credentials when the host cannot confine it`). The regression to prevent: this change alters credential handling or `secretsIn` coverage. Those cases pass unchanged.
3. Non-browser spawns still get the set-or-delete `JANISSARY_DEMOS_REPOSITORY` contract from `withJanissaryHome`. The regression to prevent: a production edit removing the variable from harness spawns while "fixing" the browser. Pinned by `src/sandbox/environment.test.ts` `spawn path environment` cases setting and deleting the variable.

## Assumptions

1. A browser spawn never passes through `withJanissaryHome`: `src/sandbox/index.ts:77` `if (options.browser) return browserSpawn(...)` runs before either `withJanissaryHome` call site.
2. One environment serves both returns: `src/sandbox/browser/spawn.ts:57` `const childEnv = browserEnv(env, tmpDir)` built before the `if (!workspaceDir || !confinable)` branch at line 58, and `browserEnv` copies only `BROWSER_ENV_ALLOW` names.
3. The allowlist omits the variable: `src/sandbox/paths.ts:219` `BROWSER_ENV_ALLOW` lists `PATH`, `HOME`, `TMPDIR`, `PLAYWRIGHT_BROWSERS_PATH`, the locale/user names and the Windows four — no `JANISSARY_DEMOS_REPOSITORY`.
4. The suite's default config confines when Seatbelt exists: `beforeEach` at `src/sandbox/browser/spawn.test.ts:66` loads a fresh temp config, `sandboxWorkspaces` defaults true at `src/config.ts:98`, and `sandboxWillConfine` at `src/sandbox/confinement.ts:11` requires workspace + enabled + `sandboxAvailable()` (darwin with `/usr/bin/sandbox-exec`, `src/sandbox/confinement.ts:7`).

## Existing functionality

1. `configureUnconfined()` at `src/sandbox/browser/spawn.test.ts:46` writes `sandboxWorkspaces: false` and loads that config; the confined case simply omits it and relies on assumption 4, exactly as `injects no credentials into a browser spawn` at line 137 does.
2. The save/restore of `getConfig().demos` in the existing case at `src/sandbox/browser/spawn.test.ts:161` is copied verbatim into the confined case.
3. `BROWSER_PATHS` at `src/sandbox/browser/spawn.test.ts:31` is the browser fixture both cases pass.

## Implementation steps

1. In `src/sandbox/browser/spawn.test.ts`: retitle the existing unconfined case to scope its title to the host it exercises, and add a confined sibling gated `it.skipIf(!sandboxAvailable())` that sets a valid `demos` setting and an ambient `JANISSARY_DEMOS_REPOSITORY`, spawns a browser into a workspace temp dir, asserts the spawn was confined (`sandbox-exec`) and the returned environment has no `JANISSARY_DEMOS_REPOSITORY`, restoring the saved setting in a `finally`. No production, spec or help files change. Build command for this step: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/sandbox/browser/spawn.test.ts`, confined case (requirement 1): `sandboxAvailable()` true, valid `getConfig().demos = { repository: 'owner/name' }`, ambient `JANISSARY_DEMOS_REPOSITORY: 'ambient/demo'` — expected: command `sandbox-exec`, no `JANISSARY_DEMOS_REPOSITORY` property. This fails against the plausible wrong implementation where the confined return applies `withJanissaryHome` (which would set `owner/name` from the valid setting).
- `src/sandbox/browser/spawn.test.ts`, unconfined case (requirement 2, preserved behavior 1): unchanged assertions, retitled only.
- Neighbouring credential and `withJanissaryHome` cases named under Preserved behavior pass unchanged (preserved behaviors 2–3).

## Out of scope

- Any change to `browserSpawn`, `BROWSER_ENV_ALLOW`, `withJanissaryHome`, or the scrub patterns.
- Giving the dedicated browser child the variable, or any demo-repository behaviour.
- Spec or help edits: the sandbox spec already promises the host-independent exclusion this repair pins.

## Verification

1. Run `npm --silent run check:diff -- --quiet` after the test edit (the plan's build command `$janissary/scripts/run.mjs check-diff` selects the same diff-scoped checks).
2. Fault-inject by hand to prove the new case bites: temporarily make the confined return in `src/sandbox/browser/spawn.ts` apply `withJanissaryHome` to `childEnv`, rerun the diff check, confirm the confined case fails while the unconfined case still passes, then revert the injection and confirm green. The change is incomplete if the injected confined return stays green.
