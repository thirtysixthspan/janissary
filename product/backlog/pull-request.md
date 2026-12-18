<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deduplicate material roughness between the palette and the bake specifications.

Existing Issue: demo/yusuf/source/materials.py repeats all 24 material roughness values in SPECS even though demo/yusuf/source/figure.py already defines them in PALETTE, and _surface_graph unpacks base_rough from the palette tuple but ignores it in favor of spec['rough'], so the untextured and baked material paths rely on two tables that match only by manual duplication. Severity: 3/10

Existing Risk: 3/10 - Changing a roughness value in the palette updates the plain-material build but silently leaves the baked roughness map at the old value, making the shipped model and plain study diverge.

Proposal Risk: 1/10 - Reading roughness from the palette removes the drift while SPECS keeps its bake-only settings, and the existing 24 materials keep their current values because every palette and SPECS roughness pair already matches.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "derive baked material roughness from the figure palette". In demo/yusuf/source/materials.py, remove the duplicated rough entries from SPECS and initialize rough from the palette roughness unpacked as base_rough in _surface_graph, or otherwise read figure.PALETTE[name]'s roughness as the single source while leaving metallic, kind, resolution, bump, and sheen settings in place. Confirm every material key in figure.PALETTE still maps to a SPECS entry and that the committed demo/yusuf/yusuf.glb, scripts/demo-yusuf.test.mjs, and the --plain path keep their behavior; a scratch Blender rebuild should continue to print the same material bake summary and produce the same model.
