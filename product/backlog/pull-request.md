<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Fix the functionality gap where a parentless head bone crashes the capture head override.

Existing Issue: `applyHeadOverride` in `demo/yusuf/camera.js` checks whether `headBone.parent` exists before updating world matrices, but it then calls `parent.getWorldQuaternion(parentWorld)` unconditionally, so a model whose named head bone is a root node throws a TypeError when a capture requests a head angle. Severity: 2/10

Existing Risk: 2/10 - A future or alternate Yusuf model whose head bone has no parent would fail instead of rendering the requested head yaw whenever a capture URL sets `head`, and the failure is silent to the automated suite because it does not exercise the head override.

Proposal Risk: 1/10 - Treating a missing parent as identity world orientation removes the crash, leaving only the small risk that an untested parentless-model orientation is still wrong.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "handle a parentless head bone in the capture head override". In `demo/yusuf/camera.js`, change `applyHeadOverride` so `parentWorld` defaults to the identity quaternion and `parent.getWorldQuaternion(parentWorld)` runs only when `headBone.parent` exists, while keeping the existing parented-neck path and the `headRest` computation unchanged. The shipped `demo/yusuf/yusuf.glb` parents `head` under `neck`, so keep that path exactly as is; verify the parentless branch with a focused scratch harness around `createCameraRig` and `applyHeadOverride` (using a parentless `head` node and a capture request with `head`), and confirm the normal served page still renders with the existing `scripts/demo-yusuf.test.mjs` scene lifecycle tests green.
