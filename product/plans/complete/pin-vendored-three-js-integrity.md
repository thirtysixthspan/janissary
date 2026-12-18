# Pin the vendored Three.js files to a committed integrity manifest and test them against it

**Complexity: 3/10** — 8 requirements and 6 test scenarios over ~20 added production lines (a new manifest plus an ESLint comment) in 1 edited file (p=4.82)

## Goal

Pull request #2652 vendors Three.js 0.187.0 and its Draco decoder into `demo/janus/vendor/three/`, outside `package.json`, the lockfile, and `check-malicious-package --audit`, and ignores the folder in ESLint. Its only tests of those files check that a few exist and that `REVISION` reads `187`, so an edit, swap, or corruption of any vendored file would pass every check while too large to read in review. This fix commits a manifest that records the release, its registry integrity, and a sha256 for every vendored file, taken from the registry tarball, and adds a test that fails whenever the vendored tree and the manifest disagree, so any change to the third-party code the page runs has to change the manifest with it in plain sight.

## Requirements

1. A manifest beside the vendored files records the package name `three`, the version `0.187.0`, the registry tarball URL `https://registry.npmjs.org/three/-/three-0.187.0.tgz`, and that tarball's integrity exactly as `npm view three@0.187.0 dist.integrity` prints it. Source: Proposal, "recording the package name (three), the version (0.187.0), the registry tarball URL … with its integrity as `npm view three@0.187.0 dist.integrity` prints it".
2. The manifest records a sha256 for every vendored file, keyed by its path under `vendor/three/`. Source: Proposal, "a sha256 for every vendored file keyed by its path under vendor/three/".
3. Every recorded hash is taken from the registry tarball, whose sha512 matches the registry integrity, and each extracted file is byte-identical to its vendored copy before its hash is written. Source: Proposal, "Take the hashes from the registry tarball rather than from the working tree".
4. The test fails when a file under `demo/janus/vendor/three/`, other than the manifest itself, is missing from the manifest. Source: Proposal, "fails when a file is missing from the manifest".
5. The test fails when a manifest entry has no file on disk. Source: Proposal, "or a manifest entry is missing on disk".
6. The test fails when any vendored file's sha256 differs from its manifest entry. Source: Proposal, "compares each sha256".
7. The test fails when the manifest's version disagrees with the `REVISION` the vendored module build reports, or when its name, tarball URL, or integrity is not that of the recorded `three` release. Source: Proposal, "also assert that the manifest's version agrees with the REVISION test".
8. The comment above the `demo/janus/vendor/` ignore in `eslint.config.mjs` names the manifest and says that re-vendoring means running `$janissary/scripts/run.mjs check-malicious-package three@<version>` first and regenerating the manifest from the tarball. Source: Proposal, "Extend the comment above the demo/janus/vendor/ ignore".

## Design decisions

- Store the manifest at `demo/janus/vendor/three/vendored.json`, the name the proposal suggests, with top-level `name`, `version`, `tarball`, `integrity`, and `files`, where `files` maps each path under `vendor/three/`, written with forward slashes, to its lowercase hex sha256. Keys are sorted so a regenerated manifest diffs cleanly. Requirements 1 and 2.
- Hash the files of the registry tarball, not the working tree. Download it with `npm pack three@0.187.0` into `temp/`, which is gitignored, confirm its sha512 matches the registry integrity, extract only the ten vendored paths, `cmp` each against the vendored copy, and hash the extracted copies (Assumption 4). Requirement 3.
- Compare the sorted list of files on disk, minus the manifest, with the sorted manifest keys in a single assertion, so one failure names both a stray file and a missing one. Then compare each file's sha256 with `node:crypto`, labelling each assertion with the file's path. Requirements 4, 5, and 6.
- Compare the manifest's version with `REVISION` through its minor component, since Three.js publishes release `r187` as npm version `0.187.x` (Assumption 5), and check the tarball URL is the registry URL built from the recorded name and version and the integrity is a sha512 SRI string. Add these as new tests in the existing "vendored Three.js" block rather than editing the existing ones, which must keep passing unchanged. Requirement 7.
- Keep the re-vendoring instructions in the ESLint comment the proposal names, the one place a maintainer touching the vendored folder's lint exemption already reads. Requirement 8.
- Reflect the guarantee in `product/specs/janissary-demo.md` as a short section describing, without paths or code, that the page runs the published release unchanged and that the tests fail when a copied file stops matching the committed record.

## Preserved behavior

1. The vendored module build and licence still exist and the licence still reads as MIT. Keep `scripts/demo-janus.test.mjs` → "vendored Three.js" → "ships the module build with the upstream licence" passing unchanged.
2. Importing the vendored `three.module.js` still reports `REVISION` `187`. Keep `scripts/demo-janus.test.mjs` → "vendored Three.js" → "is release 187" passing unchanged.
3. The files the page can load, now including the manifest, stay within 15 MB and the build sources within 10 MB. Keep `scripts/demo-janus.test.mjs` → "the model" → "keeps the page files within 15 MB and the build sources within 10 MB" passing unchanged.
4. Every script, stylesheet, and import-map entry still loads from a relative file under `demo/janus`. Keep `scripts/demo-janus.test.mjs` → "demo/janus static delivery" → "loads every script, stylesheet, and import-map entry from a relative file under demo/janus" passing unchanged.

## Assumptions

1. `demo/janus/vendor/three/` holds exactly ten files: `LICENSE`, `build/three.core.js`, `build/three.module.js`, and seven addons under `examples/jsm/` (`environments/RoomEnvironment.js`, `libs/draco/gltf/draco_decoder.wasm`, `libs/draco/gltf/draco_wasm_wrapper.js`, `loaders/DRACOLoader.js`, `loaders/GLTFLoader.js`, `utils/BufferGeometryUtils.js`, `utils/SkeletonUtils.js`), as `find demo/janus/vendor -type f` lists them.
2. `scripts/demo-janus.test.mjs:7` defines `const VENDOR = path.join(DEMO, 'vendor/three');` and `scripts/demo-janus.test.mjs:47` defines `function filesUnder(dir)`, which lists every file under a directory recursively.
3. `scripts/demo-janus.test.mjs:107` holds `it('is release 187', async () => {` importing the vendored build with `pathToFileURL` and asserting `expect(three.REVISION).toBe('187')`.
4. `npm view three@0.187.0 dist.integrity` prints `sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==` and `dist.tarball` prints `https://registry.npmjs.org/three/-/three-0.187.0.tgz`; `$janissary/scripts/run.mjs check-malicious-package three@0.187.0` reports `OK`.
5. The vendored build reports `REVISION` `'187'` for npm version `0.187.0`, so the release number is the version's minor component.
6. `eslint.config.mjs:224` reads `// demo/janus/vendor/ is Three.js vendored unchanged from npm.` above the `ignores` list that includes `'demo/janus/vendor/'`.
7. `vitest.config.ts:14` includes `'scripts/**/*.test.mjs'` in the `server` project, and `.github/workflows/ci.yml` runs on `ubuntu-latest`, so the hashes are checked against LF checkouts; the repository has no `.gitattributes`.

## Existing functionality

1. `scripts/demo-janus.test.mjs:47` `filesUnder` already walks a directory tree and is reused to list the vendored files.
2. `scripts/demo-janus.test.mjs:99` `describe('vendored Three.js', …)` is the block the new tests join.
3. `scripts/demo-janus.test.mjs:139` "keeps the page files within 15 MB…" already counts every file under `demo/janus/` outside `source/` and `reference/`, so the manifest is covered by the page budget with no change.
4. `$janissary/scripts/run.mjs check-malicious-package` (`ai/guidelines/package.md`) is the supply-chain gate the ESLint comment names for re-vendoring.

## Implementation steps

1. Write `demo/janus/vendor/three/vendored.json`. Gate `three@0.187.0`, download its tarball with `npm pack` into `temp/three-0.187.0/`, confirm its sha512 equals the registry integrity, extract the ten vendored paths, confirm each is byte-identical to the vendored copy with `cmp`, and record each extracted file's sha256 under its path with the name, version, tarball URL, and integrity. Build with `$janissary/scripts/run.mjs check-diff`.
2. Extend the "vendored Three.js" block in `scripts/demo-janus.test.mjs`. Read the manifest once at the top of the block, add a small sha256 helper with `node:crypto`, and add two tests: one comparing the sorted vendored file list, without the manifest, to the sorted manifest keys and then each file's sha256 to its entry; one checking the manifest's name, its version's minor component against the imported `REVISION`, its tarball URL against the registry URL built from name and version, and its integrity's sha512 SRI form. A mismatch reads, for example, `build/three.module.js: expected '104f…' to be '0a1b…'`. Build with `$janissary/scripts/run.mjs check-diff`.
3. Extend the comment above the `demo/janus/vendor/` ignore in `eslint.config.mjs` to name `vendor/three/vendored.json` as the record of the release, its registry integrity, and each file's sha256, checked by `scripts/demo-janus.test.mjs`, and to say that re-vendoring means running `$janissary/scripts/run.mjs check-malicious-package three@<version>` first and regenerating the manifest from the registry tarball. Build with `$janissary/scripts/run.mjs check-diff`.
4. Add a short section to `product/specs/janissary-demo.md` stating that the page runs Three.js 0.187.0 exactly as published on npm, copied beside the page, and that the project's tests fail when a copied file is changed, added, or removed without the committed record of that release changing with it. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

1. `scripts/demo-janus.test.mjs` → "vendored Three.js" → "matches its integrity manifest file for file": the sorted files under `demo/janus/vendor/three/`, excluding `vendored.json`, equal the sorted manifest keys (requirements 2, 4, and 5), and each file's sha256 equals its manifest entry (requirement 6).
2. `scripts/demo-janus.test.mjs` → "vendored Three.js" → "records the vendored release in its manifest": `name` is `three`, the version's minor component equals the imported `REVISION`, `tarball` is `https://registry.npmjs.org/three/-/three-<version>.tgz`, and `integrity` is a sha512 SRI string (requirements 1 and 7).
3. Show each new assertion fails without the manifest agreeing: with a stray file temporarily added under `demo/janus/vendor/three/`, with one manifest entry temporarily removed, and with one byte temporarily appended to a vendored file, the manifest test fails naming that path; each change is reverted afterwards. With the manifest's version temporarily set to `0.186.0`, the release test fails.
4. The existing tests named in Preserved behavior pass unchanged.

## Out of scope

1. Adding a `.gitattributes` rule to stop line-ending conversion of the vendored files on Windows checkouts with `core.autocrlf`; CI runs on Linux and the repository has no `.gitattributes` today.
2. A script that regenerates the manifest; re-vendoring is rare and the ESLint comment states the procedure.
3. Moving Three.js into `package.json` and the lockfile, or teaching `check-malicious-package --audit` to read the manifest.
4. Re-vendoring Three.js or changing any vendored file.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npx vitest run --project server scripts/demo-janus.test.mjs`, and confirm every test in `scripts/demo-janus.test.mjs` passes, including the two new ones. Then append one byte to `demo/janus/vendor/three/LICENSE` and rerun the test file: it fails in "matches its integrity manifest file for file", naming `LICENSE`. Restore the file with `git checkout -- demo/janus/vendor/three/LICENSE`, add an empty `demo/janus/vendor/three/stray.js`, and rerun: it fails listing `stray.js` among the files on disk. Delete it and rerun to confirm the suite is green. Failure looks like either mutation passing, or the clean tree failing.
