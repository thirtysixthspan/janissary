<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reduce technical debt by sharing the loft ring-point calculation between the side wall and cap vertices so cap rims cannot drift from their boundary rings.

Existing Issue: In demo/janus/soldier.js, the new addCap path duplicates loftGeometry's ring point construction (section interpolation, arc, superellipse shape, fold scale, offsets, and world position) instead of sharing it with the side-wall loop, and no test checks that cap rim positions coincide with the boundary-ring positions they duplicate. Severity: 3/10

Existing Risk: 3/10 - A later change to loft section or fold calculations can leave cap rims at stale coordinates detached from the side wall, and the current finite-position, index, and cap-area tests would not catch the drift.

Proposal Risk: 1/10 - Sharing one ring-point helper and pinning cap-rim/boundary-ring position parity is a small contained refactor covered by existing geometry and UV tests.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "share the loft ring-point calculation with cap vertices". In demo/janus/soldier.js, extract the per-ring point construction in loftGeometry (section interpolation, ringArc, exponent power, closed-seam angle handling, shapeA and shapeB, foldRadialScale, offsetA and offsetB, world position, and planar UV factors) into a shared local helper used by both the side-wall loop and addCap, and derive cap planar UVs directly from the normalized shape factors as 0.5 + shapeA / 2 and 0.5 + shapeB / 2 instead of dividing offsets by 2 * section.radiusA * radialScale and 2 * section.radiusB * radialScale. Keep the existing duplicate seam column, seam-normal averaging, start-cap V mirroring, shape, hierarchy, and pose unchanged. In scripts/demo-janus.test.mjs, extend the closed-seam and capped-end coverage to assert that each capped closed loft's cap rim vertex positions match the corresponding boundary-ring side-wall vertex positions, so any future drift fails while the existing finite-position, index, texture, and hierarchy tests continue to pass.
