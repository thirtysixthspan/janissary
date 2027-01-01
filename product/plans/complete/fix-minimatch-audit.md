# Fix minimatch CPU and memory vulnerabilities
**Complexity: 2/10** — About 18 lines across two dependency files and three requirements (p=4.18).

## Goal

Clear the reported npm audit findings for glob compilation and cache retention while preserving file searches and SSH host matching.

## Requirements

1. Every installed minimatch copy must be at least 11.0.25 because the report lists “11.0.0 - 11.0.24”.
2. Every installed @isaacs/nonrecursive-glob-match copy must be at least 1.1.11 because the report lists “1.0.1 - 1.1.10”.
3. The full audit must clear the reported findings for “GHSA-p9q2-3w37-w9wr”, “GHSA-69rp-mmxg-f33g” and “GHSA-x3pc-7mcg-p4r2”.

## Design decisions

- Raise the direct and override ranges together to ^11.0.33, the release selected by the audit dry run. Its dependency ranges select @isaacs/nonrecursive-glob-match 1.1.15 and brace-expansion 5.1.6.
- Use the existing lockfile checks to guard both patched floors across nested installations.

## Preserved behavior

1. A recursive glob must include root files and nested files. “matches ** across zero or more directory segments” catches either omission.
2. Brace expansion must stop at 64 alternatives. “caps the number of {a,b} combinations” catches a shifted limit.
3. Search filters must distinguish case. “selects case-sensitively in step with file glob” catches case folding.
4. SSH aliases must match wildcard blocks. “keeps ordinary * and ? Host patterns matching” catches lost wildcard support.

## Assumptions

1. The direct dependency and override share the range “^11.0.13” at package.json:129 and package.json:95.
2. The locked minimatch release depends on “@isaacs/nonrecursive-glob-match” at package-lock.json:7818.

## Existing functionality

1. src/file/glob/match.ts:25 uses “optimizationLevel: 2” for file searches.
2. src/file/glob/pattern-limits.ts:50 uses “braceExpand” to enforce the alternative cap.
3. src/plugins/hosts/ssh-config/parse.ts:106 uses “new Minimatch” for host patterns.
4. src/dependency-versions.test.ts:26 provides “expectAtLeast” for checking all copies of a package.

## Implementation steps

1. Check all three releases with the supply-chain gate, establish the test baseline and update both minimatch ranges in package.json. Run $janissary/scripts/run.mjs check-diff.
2. Run `npm install --ignore-scripts` to refresh package-lock.json and confirm the three selected releases. Run $janissary/scripts/run.mjs check-diff.
3. Raise MINIMUM_SAFE_VERSION in src/file/glob/minimatch-version.test.ts and add the scoped package check in src/dependency-versions.test.ts. Run $janissary/scripts/run.mjs check-diff.
4. Clarify repeated glob matching in product/specs/acp.md and check the existing help and user documentation against the results. Run $janissary/scripts/run.mjs check-diff.

## Tests

- For requirements 1 and 2, the two version tests must reject the original 11.0.13 and 1.1.0 entries and pass with the updated lockfile.
- For requirement 3, run the full npm audit. Run the existing tests in src/file/glob/, src/search/filter-paths.test.ts and src/plugins/hosts/ssh-config/parse.test.ts before and after the update.

## Out of scope

Changes to glob syntax, search limits, SSH configuration and unrelated dependencies.

## Verification

Run $janissary/scripts/run.mjs check-diff. Run `npm audit` and `npm audit --omit=dev` and expect zero vulnerabilities in both. Check `npm ls minimatch @isaacs/nonrecursive-glob-match brace-expansion` for a single patched version of each. Any reported advisory or older nested copy fails verification.
