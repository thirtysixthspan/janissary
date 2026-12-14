# fix(security): allowlist the supplied test key in the gitleaks config

**Complexity: 2/10** — ~8 added lines in one new config file, 0 existing production files edited, 3 requirements, 3 scenarios, 0 new units (p=3.54)

## Goal

`npm run security:secrets` runs gitleaks with no explicit config path, so the repository has no place to record that the supplied test key is an exception rather than a leak. Add that exception in the repository gitleaks config so scans pass over the test key while every other default gitleaks rule keeps applying. The user confirmed the supplied value is a test key, so recording it literally in the config is the requested fix.

## Requirements

1. "add sk-live-abcdef1234567890 to gitleaks exception config file": the repository gitleaks config at the project root allowlists that exact value, and no wider pattern.
2. The config extends the default gitleaks rules instead of replacing them, so detection of other credentials does not change.
3. A scan run with the repository config reports no leak for content holding only the supplied test key, and still reports a different credential-shaped value. This is the boundary case that proves Requirements 1 and 2 at the same time.

## Design decisions

- Create `.gitleaks.toml` at the project root. Gitleaks discovers `(target path)/.gitleaks.toml` when no `--config` flag, `GITLEAKS_CONFIG`, or `GITLEAKS_CONFIG_TOML` is given, and the wrapper passes none of those.
- Hold the exception as one `[allowlist]` entry whose `stopwords` list contains the exact supplied test key. A stopword is the narrowest exception available: it matches that one value and nothing broader, unlike a path or regex allowlist.
- Set `[extend] useDefault = true` in the same file. Without it a custom config replaces the default rules, so the scan would quietly stop detecting everything else.
- Keep the literal value out of the spec, the help pages, and the user documentation. The spec states the behavior in prose; only the config (and the test that pins the config) needs the exact string.

## Preserved behavior

1. When gitleaks is not installed, the secrets scan still warns and exits 0. The regression to avoid is the gate failing or going silent on a machine without the binary. Representative existing test: `warns and succeeds when gitleaks is not installed` in `scripts/security-secrets.test.mjs`.
2. When gitleaks is installed, its output and exit status still pass through unchanged, so a reported leak still fails `npm run security`. The regression to avoid is the wrapper swallowing a finding. Representative existing test: `fails with gitleaks's own exit status when it reports leaks` in `scripts/security-secrets.test.mjs`.

## Assumptions

1. `scripts/security-secrets.mjs:9` `['detect', '--no-banner', '--redact']` shows the wrapper runs gitleaks with no `--config` argument, so config discovery decides which file applies.
2. `scripts/security-secrets.mjs:2` `"Scan for committed secrets with gitleaks, the `npm run security:secrets` step."` shows this wrapper is the only entry point the change has to serve.
3. The user settled that the supplied value is a test key ("override, this is a test key"), so it may be recorded literally. A real credential would be rotated instead and never allowlisted.
4. Gitleaks 8.30.1, the version on this machine, supports `[extend] useDefault` and `[allowlist]` `stopwords`. Verification step 2 confirms that against the installed binary; if those keys are rejected, the manual check fails loudly instead of passing silently.

## Existing functionality

1. The secrets scan wrapper that invokes gitleaks and passes its status through: `scripts/security-secrets.mjs:9` `spawnSync('gitleaks', ['detect', '--no-banner', '--redact']`. Reuse it unchanged; no wrapper edit is needed.
2. The documented behavior of the scan with and without gitleaks: `product/specs/security-checks.md:7` `"### Secrets scan"`. Extend that section.
3. The subprocess test pattern for scripts, including the missing-binary case: `scripts/security-secrets.test.mjs:33` `it('warns and succeeds when gitleaks is not installed'`. The new config test follows the same colocated `.test.mjs` placement under `scripts/`.

## Implementation steps

1. Create `.gitleaks.toml` at the project root with `[extend] useDefault = true` and one `[allowlist]` entry whose `stopwords` holds the exact test key from Requirement 1, described as a documented test key. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `scripts/gitleaks-config.test.mjs` asserting the root config extends the default rules and allowlists the exact test key from Requirement 1. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Extend the Secrets scan section of `product/specs/security-checks.md` so it states that the scan reads the repository gitleaks config, that the config extends the default rules, and that the one supplied test key is allowlisted while other credentials still fail the scan. Keep the new sentences in prose with no file paths or code. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

In the new `scripts/gitleaks-config.test.mjs`, reading the root `.gitleaks.toml` from disk:

- Requirement 2: the config sets `useDefault` to true under `[extend]`, so the default rules stay in force.
- Requirement 1: the allowlist `stopwords` contains the exact supplied test key.
- Requirement 3 is covered by the manual scan in Verification, because a unit test cannot depend on the optional gitleaks binary being installed.

Preserved behavior needs no new test. The two existing tests named in Preserved behavior pin the missing-binary warning and the pass-through of a leak status.

## Out of scope

- Allowlisting any other value, pattern, path, or rule. Requirement 3's different credential must still be reported.
- Changing `scripts/security-secrets.mjs` or the `security:secrets` package script.
- Help pages and user documentation. No command, flag, or key binding changes, and no documented behavior changes wording there.
- Rotating or revoking credentials. The settled assumption is that the supplied value is a test key.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`. Both must pass, including the new config test and the preserved `security-secrets` tests.
2. Manual scan with the installed gitleaks binary, using scratch files under `temp/` that are deleted afterwards: a file holding only the supplied test key, scanned with `gitleaks detect --no-git --no-banner --redact --config ./.gitleaks.toml --source <scratch dir>`, exits 0 with no leaks found. A second scratch file holding a different credential-shaped value (a GitHub personal access token shape, which the default `github-pat` rule matches) exits 1 with a leak reported. If the config keys were wrong, step 2a errors instead of exiting 0; if `[extend]` were missing, step 2b wrongly exits 0. Either outcome means the fix did not take.
3. Run `npm run security:secrets` from the project root and confirm the installed gitleaks reports no leaks, which also proves the root config is discovered without a `--config` flag. On a machine without gitleaks the documented warning and a clean exit are the expected result instead.
