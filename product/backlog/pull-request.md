<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share heightToNormal with the zone-map generator instead of re-implementing the normal encoding inline.

Existing Issue: createZoneMaps in demo/janus/soldier.js recomputes the tangent-space normal for every sample with the same slope, length, and encode formula that heightToNormal already implements (and that the banner weave path calls), so the file carries two copies of one algorithm with only one of them tested directly. Severity: 2/10

Existing Risk: 3/10 - A later fix or clamp applied to one copy leaves the zone maps and the banner weave producing different normals from the same kind of field, and no test would catch the drift.

Proposal Risk: 1/10 - The helper is pure and already pinned by the 'derives unit-length tangent normals from a height field' test, so substituting it changes only how the array is produced.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "deduplicate the height-to-normal encoding". In demo/janus/soldier.js call heightToNormal(field, resolution) once before the pixel loop in createZoneMaps and read normals[index * 3 + channel] inside it, keeping the existing 2x2 block packing, and delete the inline slopeX/slopeY/length block. Confirm the packed normal map is byte-identical for a fixture field by comparing the produced pixels before and after in scripts/demo-janus.test.mjs, and keep the existing heightToNormal test passing.
