<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the functionality gap where lofted meshes compress textures at closed seams and collapse them onto one row at capped ends.

Existing Issue: In demo/janus/soldier.js, loftGeometry closes a ring with u values only up to (radialSegments - 1) / radialSegments before the final quad wraps back to u = 0, and gives the capStart and capEnd center vertices the same v as their rim rings, so every closed loft gets a compressed seam strip and every capped loft samples a single texture row across its cap. Severity: 5/10

Existing Risk: 5/10 - The new procedural textures show a dense compressed band along one column of every closed cloth and boot loft and flat, smeared detail on capped ends, so the surface-detail feature visibly fails normal browser inspection.

Proposal Risk: 2/10 - Proper seam and planar cap coordinates remove the artifact, but the duplicated boundary vertices must keep matching normals so no new shading seam appears, and manual browser inspection remains the only check of real WebGL output.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "fix lofted surface UV mapping at closed seams and end caps". In demo/janus/soldier.js, update loftGeometry so a closed loft duplicates its seam column at the existing ring positions with u = 1 and connects the final quad across that duplicate rather than wrapping its UV back to 0, averaging the duplicated seam normals so shading stays smooth; give capStart and capEnd fan vertices their own cap vertices with planar UVs derived from local radial offsets instead of reusing the side-wall v = 0 or v = 1 values, while leaving shape, positions, hierarchy, and pose unchanged and preserving the open-arc and gapped UV layout used by linen-placket and kaftan-bodice. Extend scripts/demo-janus.test.mjs to assert that every closed loft's seam triangles advance u by one radial step without wrapping backward and that every capped loft's cap UVs span nonzero area with finite coordinates, alongside the existing finite-position, index, hierarchy, and named-part checks. Because the tests use faked geometry and canvases, real seam and cap appearance still needs manual browser inspection.


* Close the functionality gap where generated normal maps invert the vertical slope and make surface relief read as recessed.

Existing Issue: In demo/janus/soldier.js, createTextureSet computes normalY from (up - down) * normalStrength using canvas row order that runs opposite to the flipped CanvasTexture's +V axis, so every generated normal map's green channel points toward height peaks instead of away from them. Severity: 5/10

Existing Risk: 5/10 - Every textured material lights its weave, creases, rings, and streaks with inverted vertical relief, making the surfaces look dented along one axis and undermining the procedural detail feature.

Proposal Risk: 2/10 - Negating the tangent-space Y slope and pinning it with a synthetic height-map test fixes the convention, though final visual quality still depends on manual inspection under the demo's lights.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "correct the generated normal maps' vertical slope". In demo/janus/soldier.js, change normal-map generation in createTextureSet so normalY is computed as (down - up) * normalStrength or otherwise inverted before packing into the green channel, matching the OpenGL tangent-space +V convention of Three.js normal maps after CanvasTexture flipY; leave normalX, normalized Z, the seeded height sampling, color and roughness maps, and all material tuning unchanged. Extend scripts/demo-janus.test.mjs by capturing the generated ImageData through the fake 2d context (or extracting the normal packing into a testable helper) and feeding a synthetic height peak so the test asserts the green-channel slopes on opposite sides point away from the peak and agree in sign with the red-channel slopes, while the existing structural, material-response, and network-absence tests keep passing. Manual browser inspection is still needed to confirm the rendered lighting because the tests do not run WebGL.


* Close the technical debt in the texture test double, whose discarded pixels leave the procedural generation logic unverified.

Existing Issue: The fake 2d context in scripts/demo-janus.test.mjs returns ImageData that putImageData discards and never exposes pixel data, so the new seeded sampling, map derivation, and determinism behavior has no runtime assertion despite tests named for texture generation. Severity: 4/10

Existing Risk: 4/10 - Regressions that produce flat maps, break seed reproducibility, or corrupt derived channels pass the entire suite, as an inverted normal-map green channel already does, leaving manual inspection as the only safeguard.

Proposal Risk: 2/10 - Recording generated canvas pixels in the test double and adding focused checks catches those regressions at the cost of more test runtime and stubbed canvas state to maintain.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "preserve generated texture pixels in the demo test harness and assert seeded output". Update the fake 2d context in scripts/demo-janus.test.mjs so createImageData returns real backing arrays and putImageData stores a copy on the created canvas, exposing the stored pixel data to tests through runSoldierScript; add tests that run the script twice and confirm all nine texture sets produce byte-identical color, roughness, and normal canvases (hashing or sampling arrays if full comparison is slow), that each family's maps contain non-constant variation within valid channel ranges, and that the existing palette, material-zone, color-space, wrapping, anisotropy, UV, and no-network assertions remain intact. These tests still cannot prove WebGL rendering, so keep manual browser inspection as the final visual check.
