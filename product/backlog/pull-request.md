<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep the plain-material comparison study from running the newly added full material bake.

Existing Issue: The comparison study in demo/yusuf/source/compare.py calls build.build_scene() with no argument, which now defaults to plain=False and runs materials.finish_scene over all 24 materials before the Workbench silhouette renders, so a study documented as plain-material comparison renders pays the full Cycles texture bake and inherits the bake's Standard view transform. Severity: 4/10

Existing Risk: 5/10 - Every comparison study run now performs expensive multi-material baking and can fail or change its rendered colors through the baking path that the study was never meant to exercise.

Proposal Risk: 1/10 - Passing plain=True restores the original plain-material study path and leaves the model build on its full-material default, though the script still has no automated test guarding the call.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "keep the comparison study's scene build plain". In demo/yusuf/source/compare.py, call build.build_scene(plain=True) in main so the study skips materials.finish_scene along with the Cycles bakes and color-management changes it applies, while demo/yusuf/source/build.py keeps build_scene(plain=False) as the default full-material path and its --plain flag unchanged. Leave the comparison study's CLI options, default temp/yusuf-study destination, output-path refusal, Workbench shading setup, and pose renders untouched. No automated test covers compare.py, so verify the change with a scratch study destination under temp/ in Blender and confirm the log has no Material bakes line and still writes the front, right-profile, rear, and pose stills; the committed demo/yusuf/yusuf.glb and scripts/demo-yusuf.test.mjs stay unchanged.


* Require embedded images in the GLB validator to declare a media type that matches their data.

Existing Issue: validateGlb in scripts/demo-yusuf.test.mjs runs its media-type comparison only when image.mimeType is defined (image.mimeType !== undefined && image.mimeType !== detectedMime), so an embedded image with a valid bufferView but no mimeType passes even though glTF 2.0 requires that field for embedded images and product/specs/yusuf-demo-model-validation.md says the declared media type must match the embedded data. Severity: 2/10

Existing Risk: 2/10 - A malformed GLB that omits the required mimeType on an embedded image slips past the deliverable validator, leaving the documented media-type requirement only partly enforced.

Proposal Risk: 1/10 - Requiring the declared type to equal the detected type closes the bypass, while the committed model already declares image/webp for all 72 images so its tests stay green and one new fixture pins the missing-type rejection.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "reject embedded images without a declared media type". In scripts/demo-yusuf.test.mjs, change the embedded-image check in validateGlb so a missing image.mimeType is rejected as well as a mismatched one, for example by rejecting undefined separately or comparing image.mimeType directly with detectedMime and naming the missing declaration in the error. Add a Yusuf demo GLB validator test built with encodeGlb and writeScratchGlb whose images entry has a bufferView pointing at a minimal valid embedded image payload but no mimeType, and assert that validateGlb throws for the missing or mismatched media type; keep the committed model and the existing external-URI, missing-bufferView, malformed-data, and bounds assertions passing unchanged.


* Add colocated fixtures for the new PNG, JPEG, and WebP embedded-image container validators.

Existing Issue: scripts/demo-yusuf.test.mjs adds validateWebp, validatePng, and validateJpeg with many format branches, but the shipped demo/yusuf/yusuf.glb contains only WebP images with VP8 and VP8X chunks, so no test executes validatePng, validateJpeg, or the WebP VP8L branch, and the new negative cases only corrupt a four-byte prefix or use a four-byte placeholder instead of exercising RIFF length, chunk bounds, VP8 start-code damage, PNG IHDR and IEND rules, JPEG frame and EOI rules, media-type mismatch, or an image view on a non-binary buffer. Severity: 4/10

Existing Risk: 4/10 - A defect in the untested PNG or JPEG parser or in a WebP branch can pass the suite and leave the new spec claims unenforced, so a later model carrying another image format or a malformed container can ship behind a false green check.

Proposal Risk: 2/10 - Synthetic valid and damaged fixtures pin each claimed parser branch and rejection path, though the validator still does not decode full codec payloads and future image formats will need their own fixtures.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add fixtures for the embedded-image container validators". In scripts/demo-yusuf.test.mjs, use encodeGlb and writeScratchGlb to add Yusuf demo GLB validator cases with minimal valid and deliberately damaged embedded payloads covering PNG signature, IHDR dimensions, IEND and trailing data; JPEG marker, frame dimensions, segment bounds and EOI; WebP RIFF length, chunk bounds, VP8 keyframe start code, VP8L and VP8X dimensions; a mimeType that disagrees with the data; and an image bufferView whose buffer is not the binary buffer. Assert the specific error text each case must raise so an earlier generic check cannot satisfy the test, and keep the committed-model assertions and the existing accessor and bufferView tests unchanged.


* Deduplicate material roughness between the palette and the bake specifications.

Existing Issue: demo/yusuf/source/materials.py repeats all 24 material roughness values in SPECS even though demo/yusuf/source/figure.py already defines them in PALETTE, and _surface_graph unpacks base_rough from the palette tuple but ignores it in favor of spec['rough'], so the untextured and baked material paths rely on two tables that match only by manual duplication. Severity: 3/10

Existing Risk: 3/10 - Changing a roughness value in the palette updates the plain-material build but silently leaves the baked roughness map at the old value, making the shipped model and plain study diverge.

Proposal Risk: 1/10 - Reading roughness from the palette removes the drift while SPECS keeps its bake-only settings, and the existing 24 materials keep their current values because every palette and SPECS roughness pair already matches.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "derive baked material roughness from the figure palette". In demo/yusuf/source/materials.py, remove the duplicated rough entries from SPECS and initialize rough from the palette roughness unpacked as base_rough in _surface_graph, or otherwise read figure.PALETTE[name]'s roughness as the single source while leaving metallic, kind, resolution, bump, and sheen settings in place. Confirm every material key in figure.PALETTE still maps to a SPECS entry and that the committed demo/yusuf/yusuf.glb, scripts/demo-yusuf.test.mjs, and the --plain path keep their behavior; a scratch Blender rebuild should continue to print the same material bake summary and produce the same model.
