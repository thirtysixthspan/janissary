<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Fix the fold-shading regression from splitting the head: the stubble band normalizes occlusion against its own maximum depth instead of the whole head's.

Existing Issue: In demo/janus/soldier.js the head loft is now split into the separate `head` and `shavedScalp` geometries, but bakeFigureOcclusion still derives fold-occlusion normalization from each geometry's own maximum fold depth, so the duplicated boundary vertices bake to two different colours and the stubble band's valleys - shallow next to the eye-socket valleys that stay in the rest - darken toward the 35% cap instead of the few percent they had as part of the whole head. Severity: 3/10

Existing Risk: 3/10 - The temples and nape show an exaggerated dark fold patch and a shading step at the hairline, which reads as a stubble-material defect and sends a later lighting or material fix after the wrong signal.

Proposal Risk: 1/10 - Sharing one maximum computed from the unsplit loft restores exactly the pre-split normalization; geometry, materials, and the triangle partition stay untouched.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "keep fold occlusion consistent across the split head". In demo/janus/soldier.js, compute the maximum fold depth once from the original head loft's `foldDepth` attribute before subsetting - for example inside splitLoftBand, storing it on both returned geometries as `geometry.userData.foldMaxDepth` - and in bakeFigureOcclusion use that stored value when present instead of the per-geometry maximum it computes now, leaving every other mesh on the local maximum. In scripts/demo-janus.test.mjs add a finished-figure test that finds a boundary position present in both `head` and `shavedScalp` and asserts the baked colour channel is equal for both copies, and keep the existing split, scalp, and occlusion tests passing.
