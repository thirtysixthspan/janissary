# Add seeded procedural textures and tuned PBR materials to every soldier surface

**Complexity: 4/10** — ~380 added lines, 1 existing file edited, 4 requirements, 6 scenarios (p=5.07)

## Goal

Replace the plain color zones of the completed figure with seeded procedural surface detail and tuned PBR material zones, as part of the source plan `./product/plans/complete/three-js-janissary-soldier-demo.md`. This subplan depends on `three-js-janissary-soldier-demo-4-headwear-weapons.md` and reworks only the material assignments in `demo/janus/soldier.js`: every named part from the second, third, and fourth subplans keeps its geometry and position, and gains code-generated color, roughness, and normal maps plus per-zone metalness, roughness, sheen, and clearcoat values. Studio lighting, tone-mapping exposure calibration, floor, camera framing, and animation are owned by `three-js-janissary-soldier-demo-6-lighting-camera-animation.md`, so this slice is judged on visible surface grain, weave, patina, and material response under the first subplan's basic renderer.

## Requirements

1. Surfaces carry visible procedural detail generated in code with no external image files: seeded canvas-generated color, roughness, and bump or normal textures for crimson wool twill weave, white linen weave, felt nap, leather grain, wood grain, brass patina, and brushed steel, with correct color-space and anisotropy settings. (Source requirement 19, texture-generation slice.)
2. Material zones are tuned for believable response in the same seeded generation pass: matte high-roughness wool and felt with cloth sheen, softer rough linen, semi-matte leather with subtle clearcoat, skin with moderate roughness and soft sheen, dark blue wool, metallic brass with patina-controlled roughness, metallic steel with lighter roughness, and varnished wood with grain variation. (Source requirement 19, material-tuning slice.)
3. Surface detail is higher-resolution and art-directed rather than uniform noise: seeded procedural maps at 512 to 1024 pixels with color, roughness, and normal maps derived from height fields cover cloth twill and plain weave with visible thread scale, felt nap with soft directional clumping, leather grain with darker creases and sole-edge wear, wood grain with growth rings and varnish variation, brass with warm highlights and tarnish settled in recesses, brushed steel with directional lines, skin with subtle tonal variation and lip color, and hair with strand variation. (Source requirement 23, map-resolution and derivation slice.)
4. The restrained period palette anchors every zone: deep crimson `#7a1622`, warm ivory felt `#e8e1d2`, indigo şalvar `#1d2b4a`, chestnut leather `#4a2c1a`, aged brass `#b8863b`, walnut wood `#5a361d`, and light olive skin `#c68b62`, keeping crimson shadows modeled, white highlights unclipped as far as material response allows, and brass metallic without looking flat or plastic. (Source requirement 23, palette slice; exposure calibration that protects highlights is completed by the sixth subplan.)

## Design decisions

- All maps are generated at startup in `demo/janus/soldier.js` as seeded deterministic `CanvasTexture` maps at 512 to 1024 pixels; color maps use sRGB color space, roughness and normal data maps stay linear, repeat wrapping is sized per material's real-world scale, normal-map strength is restrained to avoid shimmer, and anisotropy is set to the renderer's maximum capped at 8.
- Normal maps are derived from the same seeded height fields that drive the color and roughness variation, one generator per surface family (cloth weaves, felt nap, leather grain, wood grain, brass patina, brushed steel, skin, hair), so weave thread scale, leather creases, wood growth rings, and steel brushing lines read at realistic scale rather than as uniform noise.
- Materials stay on the built-in `MeshStandardMaterial` and `MeshPhysicalMaterial` types with per-zone metalness, roughness, sheen, and clearcoat tuned to requirement 2, assigned to the existing named material zones from the second, third, and fourth subplans without moving any geometry.
- No external texture files, HDRIs, fonts, or network assets are loaded, and no texture-loading or model-loading API is used; the page remains fully functional from `file://` and offline.
- Determinism is a settled constraint: the same seed produces the same maps on every load, so the manual surface checks in the verification section compare the same surfaces each run.

## Preserved behavior

None found. No existing demo page, Three.js page, or 3D rendering surface exists to protect, and this subplan does not modify the app's static serving in `src/serve-static.ts` (`staticFileServer` at `src/serve-static.ts:55`) or the embedded page tab in `web/src/plugins/page/PageTab.tsx`. The figure geometry, hierarchy, and poses from the second, third, and fourth subplans are unchanged; only material assignments change.

## Assumptions

1. The completed figure with named plain-color material zones exists only after the fourth subplan lands: the second subplan's (`three-js-janissary-soldier-demo-2-lofted-clothed-body.md`) clothing zones, the third subplan's (`three-js-janissary-soldier-demo-3-head-hands.md`) skin and hair zones, and the fourth subplan's (`three-js-janissary-soldier-demo-4-headwear-weapons.md`) felt, brass, steel, leather, and wood zones are all in the classic `demo/janus/soldier.js` by then.
2. The palette anchors and surface families come from the source plan requirements 19 and 23, grounded in `agent-images/hakim/metadata.json:4`, whose `prompt` value carries "deep crimson wool kaftan open at the chest to show a white linen undershirt" and "dark blue şalvar trousers loose to the knee, brown leather knee-high boots".
3. The vendored Three.js global from the first subplan (`three-js-janissary-soldier-demo-1-vendor-page-shell.md`) exposes `CanvasTexture`, `MeshStandardMaterial`, and `MeshPhysicalMaterial` on the global `THREE` object, and no external HDR environment map is needed because environment lighting arrives with the sixth subplan's `RoomEnvironment` setup.

## Existing functionality

1. The seeded generators extend the classic `demo/janus/soldier.js` and its named material zones; no new script file, module system, or external asset pipeline is introduced.
2. The structural test in `scripts/demo-janus.test.mjs`, seeded by the first subplan and extended by the second, third, and fourth, gains this slice's texture and material markers in place under the Vitest `server` project's `scripts/**/*.test.mjs` include: `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']` at `vitest.config.ts:14`.

## Implementation steps

1. Add the seeded canvas texture generators to `demo/janus/soldier.js` and assign their output to every named material zone from the earlier subplans in the same step: one deterministic generator per surface family named in the design decisions, producing color, roughness, and height-derived normal maps at 512 to 1024 pixels with sRGB color maps, linear data maps, per-material repeat wrapping, restrained normal strength, and anisotropy capped at 8, assigned to wool twill and dark blue wool, linen, felt and plume, leather grain with crease darkening and sole wear, wood grain with growth rings and varnish variation, brass patina in recesses, brushed steel, skin with tonal variation and lip color, and hair with strand variation, using the palette anchors of requirement 4 and the sheen, clearcoat, metalness, and roughness tuning of requirement 2. Give the custom lofted surfaces texture coordinates so the maps cover the clothing and boots, without changing any shape, vertex position, hierarchy, or pose. Run `$janissary/scripts/run.mjs check-diff`; the complete figure renders with visible surface detail and unchanged geometry, and no network API is touched.
2. Extend `scripts/demo-janus.test.mjs` with this slice's structural markers: the `CanvasTexture` and physical-material APIs, the palette anchors, the named material zones, the anisotropy and normal-map usage, and the continued absence of network-loading APIs (`fetch`, `XMLHttpRequest`, `TextureLoader`, `GLTFLoader`) in `soldier.js`. Run `$janissary/scripts/run.mjs check-diff` and confirm the extended test passes.

## UI design

1. **Placement and layout.** Unchanged: the completed soldier stands centered on the transparent canvas over the studio backdrop, now with visible grain, weave, and patina on every surface instead of flat color zones.
2. **Interaction.** Unchanged: passive viewing only, with no controls, pointer handlers, focusable elements, or keyboard bindings added by the material work.
3. **States.** The loading and failure status slot keeps the first subplan's behavior exactly; texture generation happens during the existing loading state before the first successful frame hides the slot.
4. **Keyboard and accessibility.** Unchanged: no key bindings, the canvas keeps the accessible name `Rotating 3D rendering of a Janissary soldier`, and the title stays `Janissary`.
5. **Visual consistency.** Crimson wool, white linen, ivory felt, indigo şalvar, chestnut leather, aged brass, walnut wood, olive skin, and dark hair show distinct material responses at realistic thread and grain scale; final exposure and lighting calibration that keeps white felt detail and brass highlights under control arrive with the sixth subplan.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project): asserts `soldier.js` uses `CanvasTexture`, `MeshPhysicalMaterial`, normal maps, and anisotropy settings, that the palette anchors and named material zones appear so the textured figure is not replaced by a simplified placeholder, and that no network-loading APIs (`fetch`, `XMLHttpRequest`, `TextureLoader`, `GLTFLoader`) appear.
- Manual browser verification tied to requirements 1 through 4: inspect each surface family at close range for weave thread scale, felt nap, leather creases, wood growth rings, brass tarnish in recesses, brushed steel lines, skin tonal variation, and hair strands, and confirm the palette anchors read correctly with crimson shadows modeled and brass metallic but not flat or plastic. Flat uniform color on any named zone fails this check.

## Out of scope

- Any geometry, hierarchy, or pose change to the figure from the second, third, and fourth subplans; adding texture coordinates to the custom lofted surfaces is part of the material work and leaves their shape, vertex positions, hierarchy, and pose unchanged.
- Renderer tone-mapping exposure calibration, shadow-map setup, environment lighting, studio lights, turntable floor, and contact shadow, owned by `three-js-janissary-soldier-demo-6-lighting-camera-animation.md`; this slice's manual check is limited to material response under the basic renderer.
- Measured camera framing, resize reframing, and turntable animation, also owned by the sixth subplan.
- External texture, HDR, font, or model files; custom GLSL shader materials; post-processing addons.
- Any visitor control, server route, new npm dependency, or change to the application UI, static serving, or embedded page tab.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes and the extended `scripts/demo-janus.test.mjs` passes.
- Manual, opened directly from disk with no server and the network panel open: confirm crimson wool twill, white linen weave, felt nap, leather grain with darker creases, wood grain with growth rings, brass with tarnish settled in recesses, brushed steel direction lines, skin tonal variation with lip color, and hair strand variation are each visible at realistic scale, the seeded surfaces look identical on reload, and no network request is made for any texture. Uniform flat color, shimmering normal maps, or any external texture request fails this check.
- Confirm the palette anchors read correctly across the figure and that geometry, pose, loading, failure, title, and accessible-name behavior from the earlier subplans is unchanged.
