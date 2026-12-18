<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reject unknown accessor component types on bufferless accessors so the GLB validator matches its functional spec.

Existing Issue: `validateGlb` in `scripts/demo-yusuf.test.mjs` validates `componentType` only after the early `continue` for accessors without a `bufferView`, so an accessor such as `{ componentType: 9999, count: 1, type: 'SCALAR' }` with no `bufferView` passes validation even though `product/specs/yusuf-demo-model-validation.md` states any accessor whose component type is outside the six glTF 2.0 types is rejected. Severity: 2/10

Existing Risk: 2/10 - A malformed GLB carrying an unknown component type on a bufferless accessor slips past the deliverable validator, leaving the documented rejection rule only partly enforced.

Proposal Risk: 1/10 - Validating `componentType` before the `bufferView` early exit closes the bypass for every accessor; the committed model uses only component types 5121, 5123, and 5126, so its existing assertions stay green while one new scratch-GLB test covers the branch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "reject unknown accessor component types even without a bufferView". In `scripts/demo-yusuf.test.mjs`, in `validateGlb`, move the `GLTF_COMPONENT_BYTE_LENGTHS.get(accessor.componentType)` lookup and its `throw new Error('accessor has unknown componentType')` above `if (accessor.bufferView === undefined) continue;`, keeping the `accessor.count` check first and the element-range computation after the `bufferView` check so existing accessors and tests keep their behavior. Add a focused test to the `Yusuf demo GLB validator` describe block that writes a minimal scratch GLB via `buildMinimalGlb` whose `accessors` array contains `{ componentType: 9999, count: 1, type: 'SCALAR' }` without a `bufferView`, and asserts `validateGlb` throws `/unknown componentType/`; the existing SHORT/UNSIGNED_INT bounds, count, missing-buffer, buffer-bound, and committed-model tests must keep passing unchanged.
