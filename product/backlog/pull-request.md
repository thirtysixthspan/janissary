<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Fix the upper-arm contact pair that never bakes because its mesh pattern cannot match the sleeve's name.

Existing Issue: In demo/janus/soldier.js, partMeshPattern('upperArms') returns /^upperSleeve-/ while the sleeve loft is named 'upperSleeve' + side ('upperSleeveLeft'/'upperSleeveRight'), so meshesForPart finds no receivers and bakeFigureOcclusion silently skips the ['upperArms','torso'] contact pair. Severity: 3/10

Existing Risk: 2/10 - The sleeve-to-torso contact shadow never appears, and because the skip is silent the same mistake can be repeated for later contact pairs without any test noticing.

Proposal Risk: 1/10 - Renaming the mesh or relaxing the pattern changes only which meshes the bake visits; the added contact shading is subtle and the strengthened test pins it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "make the upper-arm contact pair actually bake". In demo/janus/soldier.js, give the upper-sleeve loft a name the pattern matches ('upperSleeve-' + side) or relax partMeshPattern('upperArms') to /^upperSleeve/, then make the table self-checking. In scripts/demo-janus.test.mjs the test 'bakes every contact pair with the staff only as a neighbour' only asserts that SOLDIER_SOURCE contains a marker string such as 'upperSleeve', which is why the dead pair passes; extend it to build the figure through createRenderHarness and assert that every CONTACT_ZONES receiver and neighbour name resolves to at least one mesh (export a pure matcher or traverse the scene), so an unmatched pair fails loudly. Keep the existing render-harness tests passing.


* Exclude a contact pair's own meshes from its neighbour set so the sash knots stop receiving maximum self-occlusion.

Existing Issue: The ['sashKnots','sash'] pair's neighbour pattern /^sash(Wrap|Knot|Bind|Tail)/ also matches the knot meshes that are its receivers, so every knot vertex finds one of its own triangles at distance zero and bakeFigureOcclusion writes the full 35% contact darkening across the whole knot. Severity: 3/10

Existing Risk: 2/10 - The knots read uniformly darker than the sash they sit on and the real contact gradient can never appear, so a later lighting or material fix chases a wrong signal.

Proposal Risk: 1/10 - Removing the self term only drops darkening that was never intended; knot-to-wrap contact stays.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "stop the sash-knot contact bake from occluding itself". In demo/janus/soldier.js, keep each neighbour triangle's owning mesh and skip it when it belongs to a receiver mesh inside the CONTACT_ZONES loop of bakeFigureOcclusion, or narrow the 'sash' pattern used for that pair to the wrap/tail/bind meshes. In scripts/demo-janus.test.mjs add a test on the built figure that a sash-knot vertex is not uniformly at OCCLUSION_LIMIT (for example, that the knot's darkening has a value below the cap) or that no neighbour triangle comes from a receiver mesh, so the self term cannot return.


* Make the cloth lining visible or remove it: every lined outer surface is closed, so its back faces can never be seen.

Existing Issue: In demo/janus/soldier.js, addLining gives BackSide linings to the skirt (a loft closed at both ends), the collar (an extruded solid), and the cuffs (closed lathe rings), and the vent strip lies on the skirt, so from any outside camera the outer front faces occlude the lining and the promised darker interior never shows; LINING_PARTS.frontOpening is referenced only by tests. Severity: 4/10

Existing Risk: 3/10 - The lining ships with no visible effect while its structural test passes, so later work believes the openings are lined and builds on a false premise.

Proposal Risk: 2/10 - Proving visibility first and then either removing the lining or opening the surfaces touches only the demo's cloth interior and is covered by a new visibility test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "resolve the invisible cloth lining". In demo/janus/soldier.js, settle the question with a test first: in scripts/demo-janus.test.mjs, raycast from a front camera position through the front parting and the hem toward the skirt and assert whether any lining triangle is hit. If none is hit, delete the four lining meshes, the lining material, and LINING_PARTS, keeping the darkInset strips as the visible interior treatment; if the interior is meant to be seen, split the skirt panels at the front parting (and cut the vent slit) so the gap is real, then keep the lining and the raycast test as proof. Do not leave the current state, where the lining exists but cannot be seen.


* Give the stubble material zone a mesh, or remove it: the zone is generated and tested but never assigned.

Existing Issue: MATERIAL_ZONES.stubble is fully generated at startup by createMaterialSet (three 512-pixel canvas maps through createZoneMaps) and required by the zone-table test, yet no mesh in demo/janus/soldier.js is assigned the stubble material, so the shaved temples and nape that product/specs/janus-demo.md describes carry no stubble and the zone's work and test coverage are dead. Severity: 3/10

Existing Risk: 2/10 - The unused zone costs startup work and reads as delivered work in the table and tests, hiding that the scalp has no stubble treatment.

Proposal Risk: 2/10 - Splitting a scalp band duplicates vertices in place without moving them and adds one mesh, which the existing structural tests can cover.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "deliver or delete the stubble zone". In demo/janus/soldier.js, split the shaved-scalp band at the temples and nape out of the head loft along its boundary with vertices duplicated in place and no position change, name it (for example 'shavedScalp'), and assign MATERIAL_ZONES.stubble; if the band is not wanted, delete the stubble descriptor and its PATTERN_BASE_MIX and patternTable entries instead. In scripts/demo-janus.test.mjs replace the bare zone-list assertion with a check on the built figure that every MATERIAL_ZONES key is either assigned to a mesh or listed as deliberately shared (lining shares wool-green), so no zone can stay dead.


* Give the two forearm cuff meshes distinct names instead of both being 'kaftanCuff<Side>'.

Existing Issue: This commit names the sleeve loft in buildArm 'kaftanCuff' + side, but the folded lathe cuff that buildKaftanDetails mounts on the same elbow pivot already carries that name, so two different meshes answer to 'kaftanCuffLeft' and two to 'kaftanCuffRight', getObjectByName returns an arbitrary first match, and the cuff linings repeat the same name as well. Severity: 2/10

Existing Risk: 2/10 - A later lookup, test, or contact-zone pattern that means one cuff silently gets the other, and the ambiguity is invisible in the scene graph.

Proposal Risk: 1/10 - Renaming meshes changes no geometry, and only the patterns or lookups that mention them need updating.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "make forearm mesh names unique". In demo/janus/soldier.js rename the sleeve loft in buildArm to 'forearmSleeve' + side, and give each cuff lining a side-specific name in the addLining call ('kaftanCuffLining-' + side), then update partMeshPattern('forearms') if it should keep matching both sleeves. In scripts/demo-janus.test.mjs add a harness test that walks the built figure and asserts mesh names are unique, so the collision cannot come back.


* Share heightToNormal with the zone-map generator instead of re-implementing the normal encoding inline.

Existing Issue: createZoneMaps in demo/janus/soldier.js recomputes the tangent-space normal for every sample with the same slope, length, and encode formula that heightToNormal already implements (and that the banner weave path calls), so the file carries two copies of one algorithm with only one of them tested directly. Severity: 2/10

Existing Risk: 3/10 - A later fix or clamp applied to one copy leaves the zone maps and the banner weave producing different normals from the same kind of field, and no test would catch the drift.

Proposal Risk: 1/10 - The helper is pure and already pinned by the 'derives unit-length tangent normals from a height field' test, so substituting it changes only how the array is produced.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "deduplicate the height-to-normal encoding". In demo/janus/soldier.js call heightToNormal(field, resolution) once before the pixel loop in createZoneMaps and read normals[index * 3 + channel] inside it, keeping the existing 2x2 block packing, and delete the inline slopeX/slopeY/length block. Confirm the packed normal map is byte-identical for a fixture field by comparing the produced pixels before and after in scripts/demo-janus.test.mjs, and keep the existing heightToNormal test passing.
