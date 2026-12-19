# Refresh the Yusuf pull request description's stale code and test anchors

**Complexity: 1/10** — 0 production lines, 0 files, 5 requirements, 0 scenarios, 0 new units (p=2.84).

## Goal

Correct the stale code and test line anchors in pull request #2655's description so its behavior examples, screenshot captions, and verification steps point at the shipping symbols and named tests. The implementation, tests, and title stay untouched.

## Requirements

1. In `demo/yusuf/scene.js`, point capture references and the front and rear Screenshots captions at `applyCapture`, point context-restoration references at the `webglcontextrestored` handler, and replace the remaining shifted `scene.js` line ranges with current symbols. Quoted from the entry: "in `demo/yusuf/scene.js` point the capture references at `applyCapture` and the context-restoration references at the `webglcontextrestored` handler" and "Also update the front and rear Screenshots captions to cite `applyCapture` in `demo/yusuf/scene.js`".
2. In `demo/yusuf/camera.js`, point capture head references at `applyHeadOverride`, point resize references at `onResize` and `reframe`, and replace other shifted `camera.js` ranges with current symbols. Quoted from the entry: "in `demo/yusuf/camera.js` point the capture head references at `applyHeadOverride` and the resize references at `onResize` and `reframe`".
3. Replace the stale `scripts/demo-yusuf.test.mjs` line ranges and `How to verify` citations with the current test titles or describe-block names: the three tests under `Yusuf demo studio environment lifecycle`, the two tests under `Yusuf demo capture head override`, and the tests under `Yusuf demo visitor controls`, including the four named titles. Quoted from the entry: "replace the stale test line ranges and `How to verify` citations in `scripts/demo-yusuf.test.mjs` with the matching test titles or describe-block names".
4. Apply the revised description after pushing the plan and backlog change, preserving every unrelated sentence, paragraph, and the title exactly. Quoted from the task: "apply it now — after the push, never before".
5. Remove only the resolved entry from `product/backlog/pull-request.md`, leaving the other entries byte-for-byte unchanged, and promote this plan to `product/plans/complete/`.

## Design decisions

- This is a description-only correction: no application code, tests, specs, or help pages change, so no behavior regresses.
- Stale line ranges for the changed modules are replaced with their current symbol names rather than renumbered, and stale test citations are replaced with exact test or describe-block names, as the entry's Proposal requests.
- Accurate anchors in unchanged files and accurate test line citations before the shifted section stay as the author wrote them, satisfying the entry's "Update every stale reference in the PR body without editing any other sentence".
- The revised body is built from the live `gh pr view` body in `./temp/pr-body.md` and applied with `gh pr edit --body-file` only after the branch push, per Step 8 item 5.

## Preserved behavior

1. The delivered demo code and test suite continue unchanged; the existing test `loads only same-origin resources inside demo/yusuf and follows vendor helpers` in `scripts/demo-yusuf.test.mjs` still pins static delivery, and any edit to source or tests would violate this fix.
2. The pull request title and every description sentence and paragraph outside the stale anchor corrections stay byte-for-byte unchanged; the diff between the original and revised bodies must show only anchor replacements.
3. Backlog entries 2 through 5 remain byte-for-byte unchanged and the PR stays open on `demo/yusuf-bayraktar-threejs`.

## Assumptions

1. `demo/yusuf/scene.js:54` defines `function applyCapture(request)`, `demo/yusuf/scene.js:35` defines `function frame(time)`, and `demo/yusuf/scene.js:73` registers the `webglcontextrestored` handler; `demo/yusuf/scene.js:8` defines `createScene`.
2. `demo/yusuf/camera.js:51` defines `function reframe()`, `demo/yusuf/camera.js:67` defines `function refreshTarget()`, `demo/yusuf/camera.js:35` defines `function tiltBounds()`, `demo/yusuf/camera.js:72` defines `function setArea(area)`, `demo/yusuf/camera.js:77` defines `function setTilt(degrees)`, `demo/yusuf/camera.js:104` defines `function applyHeadOverride()`, and `demo/yusuf/camera.js:121` defines `function onResize()`.
3. `scripts/demo-yusuf.test.mjs:3922` starts `describe('Yusuf demo studio environment lifecycle'`, with tests at lines 3923, 3994, and 4074; line 4162 starts `describe('Yusuf demo capture head override'`, with tests at lines 4163 and 4187; line 4610 starts `describe('Yusuf demo visitor controls'`, with tests at lines 4611, 4648, 4678, 4716, and 4765.
4. The first entry of `product/backlog/pull-request.md` is the selected repair; `product/plans/draft/` is otherwise empty.

## Existing functionality

1. `ai/tasks/feature/work-pull-request-issue.md` Step 8 item 5 writes the full revised body to `./temp/pr-body.md` and runs `gh pr edit <reference> --body-file ./temp/pr-body.md` after pushing.
2. `gh pr view 2655 --json body` reads the live body; `gh pr edit` replaces it wholesale, so the revision starts from the fetched body and changes only named anchors.
3. `$janissary/scripts/run.mjs pr-check-changes` and `$janissary/scripts/run.mjs pr-commit` publish the plan and backlog changes using the branch's existing upstream; `mv` promotes the untracked plan file per Step 7.

## Implementation steps

1. Remove the resolved first entry from `product/backlog/pull-request.md` while leaving every other byte intact, move the plan from draft through ready to complete, run `$janissary/scripts/run.mjs check-diff`, and commit and push the plan and backlog change on `demo/yusuf-bayraktar-threejs`.
2. After the push, build `./temp/pr-body.md` from the current `gh pr view 2655 --json body` output and replace only the stale anchors: `scene.js` capture, context-restoration, frame, and createScene references with `applyCapture`, `webglcontextrestored`/`webglcontextlost`, `frame`, and `createScene`; `camera.js` capture-head, resize, and tilt references with `applyHeadOverride`, `onResize`, `reframe`, `tiltBounds`, `setTilt`, `setArea`, and `refreshTarget`; stale test citations with the exact current test titles or describe-block names; and front and rear Screenshots captions with `applyCapture`. Run `$janissary/scripts/run.mjs check-diff`, apply the body with `gh pr edit`, and confirm the PR remains open at the pushed head.

## Tests

Documentation-only plan with no code changes. No new tests are added. Verification reads the revised body and confirms the cited `scripts/demo-yusuf.test.mjs` test titles and describe-block names match the shipping tests under `Yusuf demo studio environment lifecycle`, `Yusuf demo capture head override`, and `Yusuf demo visitor controls`.

## Out of scope

- Editing demo application code, tests, specs, help pages, or the PR title.
- Rewriting accurate non-stale anchors in unchanged files.
- Resolving or changing the other entries in `product/backlog/pull-request.md`.

## Verification

Automated: `$janissary/scripts/run.mjs check-diff` after the plan and backlog edits and before publication.

Manual: run `gh pr view https://github.com/thirtysixthspan/janissary/pull/2655 --json body,state,headRefName,headRefOid,url` after `gh pr edit`; confirm the PR is `OPEN`, its head is `demo/yusuf-bayraktar-threejs` at `git rev-parse HEAD`, every `scene.js` and `camera.js` behavior/verification anchor names a current symbol (`applyCapture`, `webglcontextrestored`, `applyHeadOverride`, `onResize`, `reframe`, and the tilt/capture symbols), the front and rear captions cite `applyCapture`, every replaced test anchor names a current describe block or test title, no stale range from the entry remains, and a diff against the original body shows no unrelated prose change.
