<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove the duplicated banner tie offset so the banner geometry and the banner bone chain share one definition.

Existing Issue: `demo/yusuf/source/rig.py` defines `BANNER_TIE_X = STAFF_X - 0.026` for the head of `banner_1`, while `_banner_point` in `demo/yusuf/source/banner.py` computes `inner_x` from its own `STAFF_X - 0.026` literal, leaving the tied cloth edge and the bone chain origin aligned only by two matching constants. Severity: 2/10

Existing Risk: 2/10 - An adjustment to the tie offset in one module leaves the bones pivoting from a different x than the attached cloth edge, creating shear or a visible gap at the staff.

Proposal Risk: 1/10 - A single shared constant keeps the geometry and rig aligned, though the rest of the chain length and z placement still depends on manual tuning.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "share the banner tie offset between geometry and rig". In `demo/yusuf/source/banner.py` replace the inline `STAFF_X - 0.026` in `_banner_point` with `rig.BANNER_TIE_X`, which `banner.py` already imports, and keep `BANNER_TIE_X` in `demo/yusuf/source/rig.py` as the single definition used when `bone_definitions` places `banner_1`; if a figure-level constant is preferable, move it to `demo/yusuf/source/figure.py` and import it from both modules instead. Verify with a scratch model build and `npm run test:server -- scripts/demo-yusuf.test.mjs` that the tied edge remains at the same x coordinate, the banner weights and committed model remain unchanged after a rebuild, and no circular import is introduced.
