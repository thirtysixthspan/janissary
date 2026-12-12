# test(agent-lint): pin talismanOverlap runtime behavior through its ambient shim

**Complexity: 3/10** — ~6 added production lines, 1 edited file, 7 requirements (p=4.53)

## Goal

Close the technical-debt gap recorded on pull request #2531: `talismanOverlap` and its hand-written ambient declaration ship with no caller and no colocated test, so a future talisman bump or a wrong shim assumption could break the sole overlap import site at runtime while strict typechecking still passes through the shim. Add a colocated runtime test that pins the installed talisman 1.1.6 behavior through the wrapper, and apply the one wrapper change the recorded entry prescribes when the observed empty-input behavior requires it.

## Requirements

1. Two arrays with identical entries return `1` through `talismanOverlap`. (Recorded entry Proposal: "asserting identical arrays return 1")
2. Two disjoint arrays return `0` through `talismanOverlap`. (Recorded entry Proposal: "disjoint arrays return 0")
3. A partial-overlap case returns the coefficient talisman's source computes — intersection size divided by the smaller set size — using an expected value taken from the installed talisman@1.1.6 source after agent-lint dependencies are installed. (Recorded entry Proposal: "a partial-overlap case whose expected coefficient is taken from the installed talisman@1.1.6 source or documentation in agent-lint/node_modules")
4. Duplicated entries behave as talisman's set semantics dictate, with repeats collapsing before the coefficient is computed. (Recorded entry Proposal: "duplicated entries behaving as talisman's set semantics dictate")
5. Empty input on either side returns `0` from the wrapper. The installed talisman yields `NaN` for empty input (an intersection of 0 divided by a smaller-set size of 0), so the wrapper returns `0` when either argument is empty and documents that precondition beside `talismanOverlap`. (Recorded entry Proposal: "empty input on either side matching talisman's actual result. If the empty case yields NaN, change only agent-lint/src/talisman-overlap.ts to return 0 when either argument is empty and document that precondition beside talismanOverlap")
6. The test is colocated at `agent-lint/src/talisman-overlap.test.ts`, follows the colocated pattern of `agent-lint/src/rules/duplicate-instruction.test.ts`, and imports `talismanOverlap` from `./talisman-overlap.js`, so it exercises the real talisman subpath, its default export, and the ambient shim at runtime rather than a mock. (Recorded entry Proposal: "Create agent-lint/src/talisman-overlap.test.ts following the colocated pattern in agent-lint/src/rules/duplicate-instruction.test.ts, importing talismanOverlap from './talisman-overlap.js'")
7. Apart from the empty-input guard and its precondition note, the wrapper stays a pass-through: no caller and no existing test is touched, and the shim and package files do not change. (Recorded entry Proposal: "Touch no caller and no existing test")

## Design decisions

- The test imports the wrapper module itself (`./talisman-overlap.js`), never `talisman/metrics/overlap.js` directly, because the risk being pinned is exactly that the shim lets typechecking pass while the wrapper's real subpath, default export, or semantics differ at runtime (Requirement 6).
- Expected values are derived from the installed talisman@1.1.6 source in `agent-lint/node_modules/talisman/metrics/overlap.js`, which builds a `Set` from each sequence, divides the intersection count by the smaller set's size, and therefore returns `NaN` when either set is empty; the partial case asserts that formula's exact result and the duplicate case asserts the set-collapse result (Requirements 3, 4, 5).
- Empty input is handled in the wrapper only, returning `0` when either argument has length 0 before delegating, with a short precondition note beside `talismanOverlap` stating the empty case and why `0` is returned; the shim's declared type already admits empty arrays, so no declaration change is needed and none is made (Requirements 5, 7).
- No functional spec update is made: the wrapper has no caller and changes no user-visible lint behavior, so `product/specs/agent-lint.md`, which describes lint outcomes, has nothing to record yet; the behavior contract lives in the test names and the wrapper precondition note (Requirement 7).

## Preserved behavior

None found. No existing test imports `talismanOverlap` — that absence is the gap this plan closes — and the wrapper has no production caller, so there is no pinned behavior to preserve beyond the non-empty pass-through results the new test itself establishes in Requirements 1–4.

## Assumptions

1. The wrapper is the sole import site and a pure pass-through today: `import overlap from 'talisman/metrics/overlap.js';` at `agent-lint/src/talisman-overlap.ts:1` and `return overlap(first, second);` at `agent-lint/src/talisman-overlap.ts:4`.
2. The ambient shim declares the submodule's default export as `(first: string[], second: string[]) => number` at `agent-lint/src/talisman-overlap-shim.d.ts:2`, so empty arrays already typecheck and the guard needs no shim change.
3. The installed dependency is pinned exactly: `"talisman": "1.1.6"` at `agent-lint/package.json:20`, under `"type": "module"` at `agent-lint/package.json:5`, so the test runs the same ESM runtime resolution the built wrapper uses.
4. Talisman builds sets and divides by the smaller set size: `A.add(a[i])` at `agent-lint/node_modules/talisman/metrics/overlap.js:41` and `return I / A.size;` at `agent-lint/node_modules/talisman/metrics/overlap.js:60`, which yields `NaN` when either input is empty; this was verified against the installed copy before planning.
5. Agent-lint tests use Vitest with `describe`, `it`, and `expect` imported from `vitest`, as at `agent-lint/src/rules/duplicate-instruction.test.ts:3`, and colocated `.test.ts` files sit beside their source under `src/`.
6. A JSDoc precondition note beside an exported const is an existing agent-lint convention, as at `agent-lint/src/rule-registry.ts:24` (`/**`), so the wrapper note follows that shape.

## Existing functionality

1. The colocated Vitest pattern in `agent-lint/src/rules/duplicate-instruction.test.ts:73` (`describe('duplicate-instruction rule', () => {`) — reused for the new test file's structure and assertion style.
2. The wrapper and shim at `agent-lint/src/talisman-overlap.ts:1` and `agent-lint/src/talisman-overlap-shim.d.ts:1` — the exact import path, default export, and declared signature the test exercises at runtime.
3. Agent-lint's own scripts at `agent-lint/package.json:8` (`"typecheck": "tsc --noEmit -p tsconfig.json"`) and `agent-lint/package.json:9` (`"test": "vitest run"`) — the verification commands the recorded entry names for this fix.

## Implementation steps

Files touched, in landing order: the new test file first, then the wrapper's empty-input guard; no other file changes.

1. Install agent-lint dependencies if `agent-lint/node_modules` is absent (`npm install --prefix agent-lint --ignore-scripts` after the lockfile audit passes), then create `agent-lint/src/talisman-overlap.test.ts` importing `talismanOverlap` from `./talisman-overlap.js` and asserting Requirements 1–5: identical arrays return 1, disjoint arrays return 0, a partial-overlap case returns the coefficient computed from the installed talisman source, duplicated entries follow set semantics, and empty input on either side returns 0. Run `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run test` and `npm --prefix agent-lint run typecheck`; the empty case is expected to fail against the unguarded wrapper (talisman returns `NaN`), which confirms the test pins the gap before the fix.
2. In `agent-lint/src/talisman-overlap.ts` only, return `0` when either argument is empty before delegating to talisman, and document that precondition beside `talismanOverlap`; leave the pass-through delegation, the shim, and every caller unchanged. Run `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run test`, `npm --prefix agent-lint run typecheck`, and `npm --prefix agent-lint run lint` until green.

## Tests

New file `agent-lint/src/talisman-overlap.test.ts`, one `it` per scenario group, each tied to a requirement: identical arrays return 1 (Requirement 1); disjoint arrays return 0 (Requirement 2); partial overlap returns the exact fraction the installed talisman source computes for the chosen inputs (Requirement 3); duplicated entries collapse under set semantics (Requirement 4); empty input returns 0 with an empty first argument, an empty second argument, and both empty (Requirement 5). No mock of talisman is used, so a changed subpath, a missing default export, or a shim/runtime mismatch fails the suite at import or assertion time (Requirement 6). No existing test file is modified (Requirement 7).

## Out of scope

- Any caller of `talismanOverlap`, any rule or clustering change, and any change to the shim, `agent-lint/package.json`, or either lockfile.
- Updating talisman to a different version; the test pins the currently pinned 1.1.6 behavior, and a future bump that changes semantics should fail here loudly rather than be absorbed silently.
- Functional spec and help updates: the wrapper has no caller and no user-visible behavior changes in this repair.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

- `$janissary/scripts/run.mjs check-diff` green for the touched paths, plus `npm --prefix agent-lint run test`, `npm --prefix agent-lint run typecheck`, and `npm --prefix agent-lint run lint` green; never `npm run check`.
- Manual check: run the new test file on its own (`npm --prefix agent-lint run test -- src/talisman-overlap.test.ts`); every case passes, and temporarily reverting the wrapper guard makes only the empty cases fail with `NaN`, proving the test exercises the real talisman runtime through the shim rather than a stub. Failure looks like an import resolution error for `talisman/metrics/overlap.js`, an assertion showing `NaN` for empty input, or a coefficient differing from the value the installed talisman source computes.
