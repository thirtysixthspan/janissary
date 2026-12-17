# Finish Yusuf with seeded procedural PBR textures, calibrated lighting, and baked occlusion

**Complexity: 6/10** — ~650 added lines, 12 requirements, 14 scenarios, 22 new units (p=6.16)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Finish Yusuf's look: seeded 512–1024-pixel canvas maps derived from height fields give every material family visible, art-directed surface detail without loading an image at run time; palette-anchored PBR zones, Neutral tone mapping with a calibrated exposure, and a `RoomEnvironment` with controlled intensity and rotation put the colours and reflections where they belong; and baked vertex-colour occlusion, glossy clear-coated eyes with a fibrous iris, back-face lining for the kaftan's openings, and shadow flags on every figure mesh make the figure hold up close and in the round.

## Requirements

1. Every material family carries visible procedural surface detail generated in code, and the page loads no image file at run time (the reference images under `demo/janus/reference/` and `agent-images/yusuf/` are authoring inputs only): forest green, crimson, and dark brown wool twill, crimson silk with gold-thread embroidery, felt nap, leather grain, wood grain, brass patina, brushed steel, weathered skin, beard and mustache hair, plume, and the eye iris.
2. Material zones are tuned for believable response: matte high-roughness wool and felt with cloth sheen; silk with lower roughness and a strong sheen; semi-matte scuffed leather with subtle clearcoat; skin with moderate roughness and soft sheen; metallic brass and gold thread with patina-controlled roughness; metallic steel with lighter roughness; oiled wood with grain variation.
3. Surface detail is art-directed rather than uniform noise: seeded maps at 512–1024 pixels with colour, roughness, and normal maps derived from height fields, showing cloth twill at visible thread scale, a fine silk plain weave with raised gold-thread embroidery, felt nap with soft directional clumping, leather grain with darker creases, scuffs, and sole-edge wear, wood growth rings and oil variation, warm brass highlights with tarnish settled in recesses so the modelled kaşıklık dent reads, brushed steel with directional lines, weathered skin with leathery creases, sun-darkened tonal variation, scarred knuckles, the left-forearm burn, lip colour, grey-flecked hair strand variation, and shaved-scalp stubble.
4. The material palette uses the period anchors sampled from `agent-images/yusuf/south-generated.png`: forest green `#1d4424`, crimson `#8a1219` for the sash and banner, warm ivory felt `#e2d8bb`, dark brown şalvar `#3f2a18`, scuffed brown leather `#66401f`, aged brass and gold thread `#9d7526`, dark wood `#4a2c14`, weathered olive skin `#b47846`, grey-flecked hair `#4c4a47`, and faded red plume `#8c2a26`. Green and crimson shadows stay modelled, white highlights stay unclipped, and brass stays metallic without looking flat or plastic.
5. The renderer uses `THREE.NeutralToneMapping` instead of ACES filmic tone mapping. Exposure is calibrated so lit crimson on the sash and banner keeps the hue of `#8a1219` with no shift toward orange or pink, the kaftan keeps the hue of `#1d4424` with no shift toward yellow or teal, the white felt keeps its fold shading, and brass and gold-thread highlights do not clip.
6. Creases and contact areas carry baked occlusion in a per-vertex colour attribute that the cloth, leather, skin, and hair materials multiply in with `vertexColors: true`. Lofted surfaces darken in fold valleys in proportion to fold depth. Every part darkens within about 2 cm of where it meets another part: under the collar around the neck, along the sash's top and bottom edges and under its knots, in the armpits, at the boot tops, under the börk brim, under the wrist bands, and where the fingers meet the staff. Darkening tops out at 35%, fades smoothly with no visible banding, and leaves open, convex areas untouched. The banner's shape is rewritten every frame, so it carries no baked occlusion.
7. `scene.environmentIntensity` is between 0.4 and 0.6 so the warm key light, not the environment, shapes the forms, and `scene.environmentRotation` turns the brightest part of the `RoomEnvironment` reflections toward the key-light side, so highlights on brass, gold thread, and steel appear on the same side as the key-lit shading.
8. Each eyeball's material is a `MeshPhysicalMaterial` with `clearcoat` 1 and `clearcoatRoughness` at most 0.05, so each eye shows a small, sharp highlight from the key light whenever the face is in three-quarter or front view, even under the heavy brow. The brown iris texture has radial fibres and a darker ring at its outer edge.
9. The kaftan skirt panels, back vent, front opening below the sash, collar, and cuffs show a lining wherever their inside faces face the camera: a second mesh shares the outer geometry and renders only its back faces (`side: THREE.BackSide`) with a lining material, a darker, less saturated green twill at about 60% of the outer colour's lightness.
10. Every mesh in the figure, cards and banner included, has `castShadow` and `receiveShadow` set, so the staff, banner, arms, sash, axe, and börk brim cast shadows on the body without shadow acne.
11. Texture colour maps use sRGB colour space while roughness and normal data maps stay linear.
12. Tiled textures use repeat wrapping sized to each material's real-world scale, normal-map strength is restrained to avoid shimmer, and anisotropy is set to the renderer's maximum, capped at 8.

## Design decisions

- **Map ownership.** This subplan owns the tileable material maps for every zone in the table below and the eye iris canvas. The banner's colour, metalness, and roughness canvases (border, crescent, star, ornament, gold thread) come from `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md`, and the hair and plume card alpha canvases come from `three-js-janissary-soldier-demo-6-head-hands-and-grooming.md` and `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md`; this subplan supplies the weave normal where the banner has none, adds roughness and normal maps to the card materials, applies the settings below to every texture in the figure, and never redraws the banner design or the card fringes.
- **Texture generator contract.** One factory builds a map set per zone from a plain-data zone descriptor: it fills a single-channel height field of the zone's pixel size with the zone's periodic pattern, derives the normal map from that field with central differences, derives the roughness map from the same field mapped into the zone's roughness range, and derives the colour map from the zone's anchor colour modulated by the field's height plus the zone's own colour passes (thread highlights, patina in recesses, grey flecks, sun variation). Colour, roughness, and normal therefore agree because they share one field. The pattern functions are periodic over the tile in both axes, so edges wrap without a seam.
- **Determinism.** Every generator draws from a small 32-bit seeded PRNG seeded from a per-zone constant, never `Math.random`, and canvas passes run in a fixed order, so the same build draws byte-identical maps on every run and browser. The zone descriptor, the seed, and the height-field function are plain data and pure functions kept at the top level of `demo/janus/soldier.js`, so the structural test evaluates them in a bare `node:vm` context without `THREE` or `document`; only the canvas drawing and `CanvasTexture` creation are effectful.
- **UV and repeat contract.** Every geometry builder emits UVs in tile units (surface distance in centimetres divided by the zone's tile size) for the tiled zones, so one texture set per zone serves every part with `repeat` of (1, 1) and a 0.5 mm thread is the same size on a cuff and a skirt panel. The banner design maps keep their 0..1 cloth UVs, and the banner's tiled weave normal is a separate texture with its own repeat, so the weave tiles without repeating the emblems. The eye iris is one 0..1 disc, and the skin map tiles like the rest because its location-specific marks ride the vertex-colour attribute instead of the UV layout.
- **Map settings.** A single `configureTexture` helper sets `SRGBColorSpace` on colour maps only, leaves roughness, normal, metalness, and alpha maps in the default no-colour-space, sets `LinearMipmapLinearFilter` and mipmaps on, and sets `anisotropy` to `Math.min(renderer.capabilities.getMaxAnisotropy(), 8)`. Tiled maps use `RepeatWrapping`; the banner design and the iris use `ClampToEdgeWrapping` so their one-shot art never wraps. Roughness maps are grayscale (Three reads the green channel), metalness maps are grayscale (Three reads the blue channel), and normal maps carry tangent-space RGB with z in blue. Every map this subplan generates is a power of two.

- **Map sets and real-world tile sizes.** The tile size is the physical width the map covers once, chosen so a texel stays at or below about 0.25 mm on cloth, leather, and skin; 1024 pixels is reserved for the surfaces seen within arm's length (kaftan, skin, leather) and 512 suffices elsewhere, keeping the generated maps' texture memory under about 100 MB.

| Zone | Parts | Map px | Tile cm |
| --- | --- | --- | --- |
| `wool-green` | kaftan bodice, skirt panels, collar, cuffs, hem trim, back seam and vent | 1024 | 12 |
| `wool-crimson` | sash wraps, knots, tails | 512 | 12 |
| `wool-brown` | şalvar legs | 512 | 12 |
| `silk-banner` | banner grid and fringe (colour, metalness, roughness from `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md`; weave normal here) | 512 | 4 |
| `felt` | börk crown and brim | 512 | 8 |
| `leather` | boots, axe loop | 1024 | 10 |
| `wood` | staff shaft, axe haft | 512 | 16 |
| `brass` | kaşıklık, buttons, wrist bands, staff finial, bands and ferrule, axe bands | 512 | 6 |
| `steel` | axe head | 512 | 8 |
| `skin` | face, ears, neck, hands, forearms | 1024 | 10 |
| `hair` | mustache, beard, eyebrows | 512 | 4 |
| `stubble` | shaved-scalp band | 512 | 2 |
| `plume` | plume vanes and quill | 512 | 6 |
| `eye` | sclera mesh and iris disc | iris 512 | 1.2 |
| `lining` | inner faces of the lined kaftan surfaces | shares `wool-green` | 12 |

- **Material response.** One material instance per zone is shared by every mesh in that zone (the eye's sclera/iris pair and the lining variant noted below aside). Values are starting points the height/roughness maps vary within ±0.1; the palette anchor is the material's base colour and the mean of its colour map stays within ΔE2000 2 of it, so the comparison threshold of 6 is met with room for the map's variation.

| Zone | Material | Metalness | Roughness | Sheen / clearcoat | Anchor |
| --- | --- | --- | --- | --- | --- |
| `wool-green` | `MeshPhysicalMaterial` | 0 | 0.90 | sheen 0.40, sheenRoughness 0.80 | `#1d4424` |
| `wool-crimson` | `MeshPhysicalMaterial` | 0 | 0.85 | sheen 0.45, sheenRoughness 0.70 | `#8a1219` |
| `wool-brown` | `MeshPhysicalMaterial` | 0 | 0.92 | sheen 0.35, sheenRoughness 0.85 | `#3f2a18` |
| `silk-banner` | `MeshPhysicalMaterial` | gold from map, up to 1 | 0.35 base, gold at most 0.30 from map | sheen 0.80, sheenRoughness 0.30 | `#8a1219` field, `#9d7526` gold |
| `felt` | `MeshPhysicalMaterial` | 0 | 0.95 | sheen 0.30, sheenRoughness 0.90 | `#e2d8bb` |
| `leather` | `MeshPhysicalMaterial` | 0 | 0.60 | clearcoat 0.15, clearcoatRoughness 0.50 | `#66401f` |
| `wood` | `MeshPhysicalMaterial` | 0 | 0.55 | clearcoat 0.20, clearcoatRoughness 0.40 | `#4a2c14` |
| `brass` | `MeshStandardMaterial` | 1 | 0.35 | none | `#9d7526` |
| `steel` | `MeshStandardMaterial` | 1 | 0.28 | none | none; variation only |
| `skin` | `MeshPhysicalMaterial` | 0 | 0.55 | sheen 0.15, sheenRoughness 0.60 | `#b47846` |
| `hair` | `MeshPhysicalMaterial` | 0 | 0.60 | sheen 0.30, sheenRoughness 0.70 | `#4c4a47` |
| `stubble` | `MeshPhysicalMaterial` | 0 | 0.70 | sheen 0.20, sheenRoughness 0.80 | skin `#b47846` with strands `#4c4a47` |
| `plume` | `MeshPhysicalMaterial` | 0 | 0.80 | sheen 0.40, sheenRoughness 0.60 | `#8c2a26` |
| `eye` | `MeshPhysicalMaterial` | 0 | 0.12 | clearcoat 1, clearcoatRoughness 0.03 | none |
| `lining` | `MeshStandardMaterial` | 0 | 0.95 | none | 60% lightness of `#1d4424`, desaturated |

- **Card materials keep their alpha contract.** The hair and plume card materials set only colour, roughness, and normal maps plus vertex colours on top of the earlier `alphaToCoverage: true`, `alphaTest: 0.5`, `transparent: false`, and `DoubleSide` settings; they never enable `transparent` or drop `alphaTest`, because that would reintroduce sorting artifacts and hard shadow edges.
- **Normal strength.** `normalScale` is at most 0.6 on cloth, felt, skin, plume, stubble, and brass, at most 0.8 on leather, wood, and hair, and at most 0.5 on the banner weave and steel, so the maps read at arm's length without shimmer under rotation.
- **Tone mapping and exposure.** The renderer sets `THREE.NeutralToneMapping` and `toneMappingExposure` from a named `EXPOSURE` constant; ACES filmic never appears. Neutral is Khronos's PBR Neutral curve, in core since r162, which keeps base colours close to their authored values, so the anchors stay readable after tone mapping. `EXPOSURE` is calibrated once during implementation by screenshotting the page at elapsed time 0 (front) and about 2.5 s (three-quarter) at candidates from 0.5 to 1.5 in 0.1 steps and sampling 9×9-pixel patches from the lit sash band, banner field, kaftan lit fold, felt crown, and brass kaşıklık highlight. The chosen value is the largest candidate where no patch channel exceeds 250/255, the crimson and green patches' CIELAB hue angles stay within 3° of `#8a1219` and `#1d4424`, and the felt patch's luminance standard deviation stays at least 10% of its mean. The final value is committed in the constant and reported in the pull request.
- **Environment.** `scene.environment` is the PMREM texture from `PMREMGenerator.fromScene(new RoomEnvironment(), 0.04)`, `scene.background` stays null so the CSS studio gradient shows through the alpha canvas, and `scene.environmentIntensity` is 0.5. `scene.environmentRotation` is yaw-only: its y angle in radians is the key light's azimuth, `atan2(key.position.x, key.position.z)`, with x and z left at 0, so the room's wall reflections follow the key light while its ceiling panel keeps lighting from above; the rotation is computed from the light's position rather than typed as a magic angle.
- **Eyes.** The sclera and the iris disc each get a `MeshPhysicalMaterial` with `clearcoat` 1 and `clearcoatRoughness` 0.03, roughness 0.12, and metalness 0. The iris canvas is 512 pixels: warm brown radial fibre strokes from the pupil edge to the rim, alternating lighter and darker fibres, a darker limbal ring in the outer 8% of the radius, and a black pupil left by the geometry. The sclera map is plain warm white with faint red veining, and neither material receives vertex colours.
- **Occlusion bake inputs.** The bake runs once at startup after assembly. It writes one Float32 three-component `color` attribute holding a linear multiplier, not an sRGB colour. The fold term comes from the loft helper's signed fold displacement: only inward (valley) displacement counts, normalized by the part's largest valley depth and eased with a smoothstep, scaled by 0.35. The contact term comes from the `CONTACT_ZONES` table below: for each receiver vertex, the shortest distance to the neighbour mesh's triangles (with a bounding-sphere rejection first), mapped from 2 cm (no darkening) to 0.5 cm or closer (full), eased with a smoothstep, and scaled by 0.35. The two terms combine as their maximum, so total darkening never exceeds 35%, and both are exactly zero on open, convex surfaces.

| Receiver | Neighbour |
| --- | --- |
| neck | collar |
| sash bands and tails | kaftan bodice and skirt |
| sash knots | sash bands |
| upper arms and sleeves | torso |
| boot shafts | şalvar legs |
| head and scalp | börk brim |
| forearms | wrist bands |
| fingers | staff |

Each pair is baked in both directions, so each part of the pair both receives and neighbours, except the staff, which is a neighbour only because its wood and brass materials carry no vertex colours.

- **Occlusion attribute coverage.** Every mesh using a material with `vertexColors: true` gets the attribute, initialized to white, because an unbound colour attribute renders black. The wool, felt, leather, skin, hair, plume, stubble, and lining materials enable it; brass, steel, wood, silk-banner, and eye do not, and the banner grid and fringe never receive the attribute. The same attribute carries the few location-specific tints the tiled skin map cannot: lip colour, the left-forearm burn, and knuckle scars, multiplied after occlusion as `(1 − darkening) × tint`; tints come from the anchors (`#b47846` skin, crimson-shifted lips and burn) and fade over about 5 mm so they never band.
- **Lining.** One lining mesh is added per outer mesh that carries a lined surface: every kaftan skirt panel, the back vent, the collar, and each cuff. The front opening below the sash is the gap between the front skirt panels, so the panel linings are what show there and no separate strip is added. Each lining shares the outer mesh's geometry and parent, so its transform follows exactly. The lining material is a `MeshStandardMaterial` with the `wool-green` colour, roughness, and normal maps, a `color` at 60% of the anchor's lightness and 30% desaturated, roughness 0.95, metalness 0, `side: THREE.BackSide`, and vertex colours. The outer cloth materials are `FrontSide` and the lining is the only thing drawn on their reverse, so front and back faces never cover the same pixel and no polygon offset is needed.
- **Shadow flags.** After assembly one traversal sets `castShadow` and `receiveShadow` to true on every mesh under the figure root, including the banner, fringe, cards, eyes, wrist bands, and lining; no mesh opts out. The turntable floor is staging and keeps `receiveShadow` with `castShadow` false, and the contact-shadow blob keeps both false. If the coincident lining shows shadow acne, the fix is the lining material's `shadowSide`, never disabling its flags.

## Preserved behavior

None found. The demo is new in this feature, and this subplan only adds material, texture, lighting-calibration, occlusion, lining, and shadow-flag finishing to the figure earlier subplans build; no application behavior outside `demo/janus/` changes.

## Assumptions

1. The palette anchors are 11×11-pixel medians sampled from lit areas of the 1254×1254 `agent-images/yusuf/south-generated.png` and rounded to a representative tone; the raw medians recorded in `three-js-janissary-soldier-demo.md` are kaftan `#19411f`/`#214a27`, sash `#96151b`, felt `#e3d9bc`, brass `#9d7526`, skin `#b47846`, şalvar `#432d1a`, boot `#6a4626`, and beard `#535253`, so this plan's requirement 4 kaftan `#1d4424`, sash `#8a1219`, and felt `#e2d8bb` are rounded forms of them.
2. The materials the anchors tone are named at `agent-images/yusuf/metadata.json:4` ("Bold, saturated period-appropriate color palette", "deep forest green kaftan", "crimson sash", "dark brown şalvar trousers", "scuffed brown leather boots", "tall white felt börk headdress", "dented brass kaşıklık holder", "faded red plume", "weathered olive skin", "grey-flecked mustache"). The staff and plume are drawn mostly in outline and shadow, so their anchors fit the sampled neighbours rather than reading directly.
3. `THREE.NeutralToneMapping` is a core constant of `three@0.187.0` (`src/constants.js`: `export const NeutralToneMapping = 7;`), and `RoomEnvironment` is the addon `examples/jsm/environments/RoomEnvironment.js` that `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md` bundles onto the `THREE` global (`demo/janus/vendor/three-0.187.0/three.global.js`).
4. The figure's parts, named material zones, pivot hierarchy, loft helper, floor, lights, and shadow map exist in `demo/janus/soldier.js` from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`, `three-js-janissary-soldier-demo-6-head-hands-and-grooming.md`, `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md`, and `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md`; there is no `demo/` directory in the repository yet (`ls demo` prints `No such file or directory`), so every `demo/janus/` file this plan names is delivered by an earlier subplan.
5. The renderer from `three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md` is antialiased with an alpha canvas, sRGB output, and a pixel ratio capped at 2, so this subplan only adds tone mapping, exposure, and environment settings.
6. Chrome treats `file://` pages strictly: `fetch` fails and an image from a `file:` URL counts as cross-origin for `texImage2D`, so all maps are canvases generated in code (https://hacks.mozilla.org/2011/06/cross-domain-webgl-textures-disabled-in-firefox-5/).
7. The key light is the warm directional light from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` ("a warm key light"), so its position vector is readable when the environment rotation is computed.

## Existing functionality

1. The loft helper's fold-ridge modulation ("optional fold-ridge modulation", delivered by `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`) is extended to write the occlusion attribute from its signed fold values.
2. The named material zones from `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md` ("Group parts by name and material zone (felt, wool, silk, leather, brass, wood, steel, plume)") let one material per zone attach without re-finding geometry.
3. The studio lights from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` supply the key light whose azimuth drives `scene.environmentRotation`.
4. The banner grid and its canvas maps from `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md` are reused; this subplan configures and extends them rather than rebuilding them.
5. The vendored `THREE` global and the renderer's capabilities from `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md` and `three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md` give `PMREMGenerator`, `RoomEnvironment`, and `renderer.capabilities.getMaxAnisotropy()`.
6. The Vitest `server` project (`vitest.config.ts:14`, `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`) hosts the extended assertions in `scripts/demo-janus.test.mjs`, the file `three-js-janissary-soldier-demo-1-vendor-threejs-global-bundle.md` creates.

## Implementation steps

1. In `demo/janus/soldier.js`, add the plain-data `MATERIAL_ZONES` table, the per-zone descriptors, the seeded PRNG, the pure `seededHeightField` and `heightToNormal` functions, and the canvas-drawing factory. Generate the colour, roughness, and normal maps for every zone, retile the geometry UVs to tile units, split the shaved-scalp band (temples and nape) into its own mesh along its boundary (vertices duplicated in place, no position change) so it takes the stubble zone, and assign one material per zone. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `configureTexture` and apply it to every texture in the figure, including the banner's and the cards' earlier maps; add the banner's tiled weave normal with its own repeat. Build the silk, eye (sclera and iris), and lining materials and the iris canvas. Run `$janissary/scripts/run.mjs check-diff`.
3. Set `renderer.toneMapping` to `NeutralToneMapping`, add the `EXPOSURE` constant, build the PMREM `RoomEnvironment`, and set `environmentIntensity` to 0.5 and `environmentRotation` from the key light's azimuth. Calibrate `EXPOSURE` by the documented patch method and record the result. Run `$janissary/scripts/run.mjs check-diff`.
4. Extend the loft helper to emit signed fold values into the occlusion bake, add the `CONTACT_ZONES` table and the one-time bake that writes the combined `color` attribute (occlusion times the three location-specific tints), initialize it to white on every mesh using a vertex-colour material, and enable `vertexColors` on the wool, felt, leather, skin, hair, plume, stubble, and lining materials. Run `$janissary/scripts/run.mjs check-diff`.
5. Add the lining meshes for the skirt panels, back vent, collar, and cuffs (the front opening below the sash shows the panel linings) and run the post-assembly traversal that sets `castShadow` and `receiveShadow` on every figure mesh. Run `$janissary/scripts/run.mjs check-diff`.
6. Extend `scripts/demo-janus.test.mjs` with the quality-finishing group and the bare-`node:vm` assertions on the zone table and the pure map and occlusion functions. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Appearance.** The same figure and staging, now with visible twill, silk sheen, felt nap, leather grain, wood rings, brass patina, brushed steel, skin weathering, hair strands, and a glossy fibred iris; the palette reads as the period anchors under Neutral tone mapping, and the warm key still shapes the forms while the environment only fills reflections.
2. **States.** Loading, WebGL failure, and script-load failure are unchanged from the page shell; this subplan adds no new visible text or control.
3. **Interaction.** Still passive: no controls, focusable elements, or key bindings are added.
4. **Accessibility.** The canvas name and document title are unchanged, and the new texture canvases are not in the DOM; only the authoring swatch view appends them, and it stays URL-only.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project via `vitest.config.ts:14`), quality-finishing group, asserting on `demo/janus/soldier.js`:
  - Tone mapping and environment (requirements 5, 7): `NeutralToneMapping` is present and `ACESFilmicToneMapping` is absent; `toneMappingExposure`, `environmentIntensity`, `environmentRotation`, and `PMREMGenerator` appear; `environmentIntensity` is a number in [0.4, 0.6].
  - Texture settings (requirements 11, 12): `SRGBColorSpace` is assigned only to colour maps, `RepeatWrapping`, `anisotropy`, `getMaxAnisotropy`, `normalScale`, and `CanvasTexture` appear, and no `TextureLoader`, `fetch`, `XMLHttpRequest`, or `GLTFLoader` is used.
  - Material and finishing markers (requirements 1–4, 8–10): `MeshPhysicalMaterial`, `sheen`, `clearcoat`, `clearcoatRoughness`, `vertexColors`, `BackSide`, `castShadow`, and `receiveShadow` appear, and the anchors `#1d4424`, `#8a1219`, `#e2d8bb`, `#3f2a18`, `#66401f`, `#9d7526`, `#4a2c14`, `#b47846`, `#4c4a47`, and `#8c2a26` appear in the zone table.
- The same file, bare-`node:vm` group (no `THREE`, no `document`), asserting the pure parts:
  - `MATERIAL_ZONES` covers every zone name the parts use, every zone has a power-of-two map size in [512, 1024], a positive tile size, a base hex, and a roughness in [0, 1].
  - `seededHeightField` returns the same array for the same seed and a different one for a different seed, with every value in [0, 1], and wraps without a seam: the difference between opposite edges is no larger than the largest interior adjacent-sample difference.
  - `heightToNormal` maps a flat field to (0.5, 0.5, 1), tilts a ramp in the expected direction, and returns unit-length vectors.
  - `foldOcclusion` is 0 on a convex ridge and at most 0.35 in the deepest valley; `contactOcclusion` is 1 at 0 cm and 0 at 2 cm and decreases monotonically; the combined darkening is at most 0.35 for every sampled depth and distance.
  - `CONTACT_ZONES` includes every pair the requirement lists and names only parts that exist, with the staff only as a neighbour.
  - `LINING_PARTS` names the four lining meshes (skirt panels, back vent, collar, cuffs) and records that the front opening is covered by the skirt panels, and the eye constants are `clearcoat` 1 and `clearcoatRoughness` at most 0.05.
- Manual browser verification covers the rest, because canvas generation and WebGL rendering are not meaningfully exercised in the Node test project (see Verification).

## Out of scope

- Geometry, parts, and proportions: no new body part or silhouette change beyond the figure these finishing passes build on. Splitting the shaved-scalp band into its own mesh along its boundary so it can carry its stubble material is allowed, because vertices are duplicated in place and no position changes.
- The banner's design canvases, gold emblems, and fringe alpha map (delivered in `three-js-janissary-soldier-demo-8-banner-silk-and-fringe.md`).
- The hair and plume card alpha maps and their `alphaToCoverage` technique (delivered in `three-js-janissary-soldier-demo-6-head-hands-and-grooming.md` and `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md`).
- The idle pose, turntable rotation, and banner breeze; the banner carries no baked occlusion for the moving shape.
- The `?view=` authoring modes and the comparison script; this subplan retains each texture's canvas on the zone table so they can be shown later.
- Post-processing addons such as `EffectComposer`, SSAO, or bloom; custom GLSL shaders; subsurface-scattering skin shaders; particle or hair-strand systems.
- Any image file as a runtime texture, and any new npm dependency.
- Changing the CSS studio backdrop, vignette, or page shell.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for `demo/janus/soldier.js` and the extended `scripts/demo-janus.test.mjs` passes.
- Watch a full turn and pause on front, three-quarter, side, and back views: lit crimson reads as deep crimson (not orange or pink), the kaftan as deep forest green (not yellow or teal), white felt keeps fold shading, and brass and gold-thread highlights are bright but not clipped. Confirm no material reads flat or plastic.
- Confirm fold valleys, the collar, both sash edges and knots, armpits, boot tops, börk brim, wrist bands, and the grip on the staff show soft darkening with no banding, while open convex areas are untouched, and that the banner shows no baked darkening.
- Confirm the figure is shaped by the warm key light rather than evenly lit, and that highlights on brass, gold thread, and steel sit on the key-lit side; rotate the view and confirm they do not jump to the opposite side.
- Confirm each eye shows a small sharp highlight in front and three-quarter views, each brown iris has radial fibres and a darker outer ring, the lip, burn, and knuckle-scar tints are smooth with no visible banding, and the shaved scalp shows fine stubble rather than a flat dark cap.
- Look into the front opening below the sash, the back vent, and the cuffs: a darker green lining, never a black or see-through hole, and no z-fighting.
- Confirm the staff, banner, arms, sash, axe, and börk brim cast soft shadows on the body or floor with no acne, detached shadows, or peter-panning, and that the lining casts no extra shadow silhouette.
- Confirm wool, silk, felt, leather, wood, brass, gold thread, steel, skin, hair, and plume show distinct responses and visible grain, weave, or patina at realistic scale rather than flat uniform colour, and that textures do not shimmer while rotating.
- With the network panel open or the machine offline, confirm the page makes no network request and loads only local `file://` assets.
