# Build the crimson silk sanjak banner with gold-thread emblems and an alpha-fringed edge

**Complexity: 5/10** — ~450 added lines across one script and its test, 8 requirements, 12 test scenarios, 5 new units (p=5.736)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Hang Yusuf's heavy crimson silk banner from the upper staff as one double-sided surface: a preallocated grid at its rest drape, seeded canvas maps that draw the silk weave, the broad gold border, the crescent, star, and ornament seen in the Yusuf views, and a gold-thread fringe along the fly and lower edges. No image file is loaded at run time; the design is vector-drawn in code, and the back face shows the design mirrored as single-layer silk does. The rest drape is written by one pure function whose contract `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md` later extends with the time parameter.

## Requirements

1. The figure carries a heavy crimson silk sanjak banner tied along the upper staff from just below the finial, on the side away from his body, sized so its rest silhouette matches the banner outline in the Yusuf south view. (`agent-images/yusuf/metadata.json:4`, "a heavy crimson silk sanjak banner trimmed in gold thread"; source requirement 42.)
2. The hoist edge ends at least 20 cm above the right hand, so the hand grips bare staff. (Source requirement 42.)
3. The banner's face carries a broad gold border and the gold crescent, star, and ornament the Yusuf views show, drawn in code as vector paths on a seeded canvas; no image file is loaded. (Source requirement 42; source plan Assumption 10.)
4. A short gold-thread fringe runs along the fly and lower edges as an alpha-fringed band of the same cloth: its seeded canvas map draws separate threads with transparent gaps between them, its material uses `alphaToCoverage: true` with an `alphaTest` of 0.5, it is not `transparent`, and it casts shadows that follow the fringe. (Source requirement 42; the fringe part of source requirement 39.)
5. The embroidered areas read as metal, with high metalness and lower roughness coming from the same packed data canvas as the colour design, while the crimson silk keeps a soft sheen. (Source requirement 42.)
6. The banner is one double-sided surface: from behind, the same border and emblems show mirrored through the cloth, as on single-layer silk, with no second back-face mesh. (Source requirement 42; the banner part of source requirement 21.)
7. The banner mesh is one preallocated indexed grid of 64 columns across the cloth by 48 rows down it (3,072 vertices), with position, normal, and UV attributes and an explicitly assigned bounding sphere that covers the rest drape and the later breeze sweep; the position and normal arrays use dynamic usage, so later per-frame updates never reallocate or recompute bounds. (Source requirement 44.)
8. The rest drape is written by one pure function, `bannerRestDrape(positions, normals)`, which returns `{ positions, normals }` referencing the same two arrays it was given: the hoist column stays pinned to the staff, each row is an arc of that row's rest width whose tangent turns smoothly from horizontal at the hoist to 60° below horizontal at the fly, the cloth is planar in the frontal plane, and every normal is unit length. The `bannerShape(seconds, positions, normals)` of `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md` keeps the same return shape and must reproduce it within 1e-9 at `seconds` 0.

## Design decisions

- **Grid.** One indexed `BufferGeometry` of 64 columns from hoist to fly by 48 rows from top to bottom (3,072 vertices, 5,922 triangles) satisfies the source's "at least 48 × 64 vertices" in both directions. Column 0 is the hoist and row 0 the top edge. `position` and `normal` are `Float32BufferAttribute`s in `DynamicDrawUsage`, `uv` is static, and a static index buffer defines two triangles per cell. `BANNER_GRID` records the column and row counts, the hoist top and bottom heights, the widest row's width, the hoist height, and the bounding radius as plain numbers so the pure drape and the test can read them. A stack of planes or a bare `PlaneGeometry` is rejected: one grid is what `three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md` rewrites in place.
- **Bounds.** Assign `geometry.boundingSphere` explicitly once, centred on the hoist midpoint with radius equal to the widest row's width plus half the hoist height plus 10 cm (the 6 cm ripple crest allowance plus margin). That covers the rest drape and every later droop between 45° and 70°: no point on the cloth can be farther from the hoist midpoint than its arc length along the cloth, which is at most the width plus half the hoist height. Leave `frustumCulled` true and never recompute bounds.
- **UV layout.** u = column/63 and v = row/47, so the design spans the cloth exactly once with no tiling. Both textures use `ClampToEdgeWrapping` and `flipY = false`, so canvas row 0 maps to the top edge (v = 0) and column 0 to the hoist (u = 0). Normalizing per row keeps the border parallel to the fly and bottom edges where the reference outline narrows.
- **Rest drape.** `bannerRestDrape(positions, normals)` is pure (no `THREE`, no DOM) and writes in place. One normalized droop curve shared by every row has unit arc length, starts horizontal at the hoist, ends 60° below horizontal at the fly, and turns its tangent with a smooth monotone easing so curvature is spread along the cloth rather than concentrated at the fly. Each row scales the curve by its rest width from the banner entry of `REFERENCE_PROFILES` and offsets it down the hoist by its row's height. All z values are 0 and every normal is (0, 0, 1) in the banner's local frame. H is the hoist-edge height, not the banner's lowest point: the fly hangs well below the hoist bottom, which is what lets the hoist stay clear of the right hand.
- **Hoist pin.** Column 0 sits on the staff's outward surface in the staff group's local frame, just below the finial, and is never displaced. The banner is a child of the staff group, so it turns with the figure and rocks with the 1° staff tilt without extra work. The hoist bottom is at least 0.20 m above the right-hand grip height recorded in `ARM_RIG`.
- **Canvas map set.** Two seeded 1024-pixel-square canvases from one seed: the colour canvas (sRGB, used as `map`) and a packed finish canvas (linear, used as both `roughnessMap` and `metalnessMap`, which read green and blue). The colour canvas draws the fine plain silk weave around `#8a1219`, the gold border, crescent, star, and ornament around `#9d7526`, and the fringe gaps in its alpha channel. The finish canvas writes silk roughness about 0.65 and metalness 0, and gold-thread roughness about 0.30 and metalness 1. No normal or bump map is generated here.
- **Emblems.** The border is a broad double rule inset just inside the fringe band. The crescent and star sit in the upper third and the ornament is centred below them, all matched to the south view's banner region scaled into UV space. They are filled vector paths (offset arcs for the crescent, a star polygon, and a mirrored ornament outline), not sampled pixels from the reference.
- **Fringe band.** The fringe is the outer band of the same grid, not a second mesh: the last two column intervals along the fly and the last two row intervals along the bottom, about 3% of each edge. The canvas draws a 3 mm knotted header, then separate 1.5 mm gold threads at 3 mm pitch with seeded length variation, leaving transparent gaps. Because the band is part of the deformed surface, the fringe follows the edge in every later shape without extra work, and `alphaTest` gives the shadow pass the same cut-out.
- **Material.** One `MeshPhysicalMaterial` with `side: THREE.DoubleSide`, the colour `map` and the packed finish texture, scalar `roughness` and `metalness` of 1 so the maps act directly, silk `sheen` of 1 with a warm ivory sheen colour and `sheenRoughness` about 0.45, `alphaTest` 0.5, `alphaToCoverage: true`, and `transparent: false`. `castShadow` and `receiveShadow` are true, with no custom depth material.
- **Back face.** Double-siding the same UV-mapped surface gives the mirrored back design for free: from behind, the border and emblems read reversed, as single-layer silk does. No lining or second mesh is added.
- **No image at run time.** The design is vector-drawn because the page opens from `file://` and Chrome refuses `file:` images as WebGL textures (source plan Assumption 14), and the source plan's requirement 19 forbids loading image files at run time; the Yusuf views are authoring inputs only.

## Preserved behavior

None found. The banner is a new part of a new figure.

## Assumptions

1. `agent-images/yusuf/metadata.json:4` carries the banner description "a heavy crimson silk sanjak banner trimmed in gold thread".
2. The three Yusuf views show the banner with a gold border, a gold crescent and star near the top, and a gold ornament below them (`three-js-janissary-soldier-demo.md`, Assumption 10, which cites `agent-images/yusuf/metadata.json:4` and the verified images).
3. The staff with its finial, bands, and ferrule exists from `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md`, and `ARM_RIG` records the right-hand grip height from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`.
4. `REFERENCE_PROFILES` in `demo/janus/soldier.js` carries the banner's rest outline and landmarks baked from `profiles.json` by `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`.
5. The antialiased MSAA canvas supports `alphaToCoverage`, and the shadow pass honours `alphaTest`, per the source plan's fringe decision ("Feather and hair fringes use `alphaToCoverage` cards, not alpha-blended transparency"): the cards are not `transparent`, and the `alphaTest` value makes the shadow pass cut out the same fringe.
6. Chrome treats `file://` pages strictly: "fetch from file:// fails, and an image loaded from a file: URL counts as cross-origin for texImage2D" (`three-js-janissary-soldier-demo.md`, Assumption 14), so the banner loads no image file.

## Existing functionality

1. The staff, finial, bands, and hand grip from `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md` and `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md` are the banner's mounting points.
2. The alpha-fringed card technique from `three-js-janissary-soldier-demo-6-head-hands-and-grooming.md` and the plume cards from `three-js-janissary-soldier-demo-7-uniform-equipment-and-staff.md` is reused for the fringe.
3. The Vitest `server` project (`vitest.config.ts:14`, `'scripts/**/*.test.mjs'`) hosts the extended structural assertions in `scripts/demo-janus.test.mjs`.

## Implementation steps

1. In `demo/janus/soldier.js`, add `BANNER_GRID` and `createBannerGeometry()`: build the 64 × 48 indexed grid with dynamic position and normal attributes, a static uv attribute and index, and the explicit bounding sphere. Parent the mesh to the staff group with its hoist just below the finial and its hoist bottom at least 20 cm above the right-hand grip. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `bannerRestDrape(positions, normals)` and run it once after the grid is built to write the rest positions and normals. It must touch no `THREE` or DOM symbol, so it runs in a bare `node:vm` context. Run `$janissary/scripts/run.mjs check-diff`.
3. Add `createBannerMaps()`: draw the seeded colour canvas (silk weave, gold border, crescent, star, ornament, fringe alpha) and the packed finish canvas, then return the two `CanvasTexture`s with their colour spaces, clamp wrapping, and `flipY = false`. Run `$janissary/scripts/run.mjs check-diff`.
4. Add `createBannerMaterial()` with the double-sided silk material and assign it to the banner mesh; enable shadow casting and receiving. Run `$janissary/scripts/run.mjs check-diff`.
5. Extend `scripts/demo-janus.test.mjs` with the banner group below. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Placement.** The banner hangs from the upper staff on Yusuf's right, away from his body, its hoist tied below the brass finial and its fly drooping outward and down; at rest it stays inside the camera framing margin and never touches the figure.
2. **Front and back.** The front shows crimson silk with the gold border, crescent, star, and ornament; as the turntable turns, the back shows the same design mirrored through the cloth, and the fly and lower edges end in a soft gold fringe rather than a hard cut edge.
3. **Interaction.** Unchanged: a passive showcase with no controls or focusable elements.

## Tests

- `scripts/demo-janus.test.mjs` (extended), banner group (requirements 1–8): in the bare `node:vm` context established by `three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`, assert `BANNER_GRID`, `bannerRestDrape`, and `ARM_RIG` are defined, then call `bannerRestDrape` on 64 × 48 × 3 arrays and assert:
  - It returns `{ positions, normals }` whose two properties are the arrays it was given.
  - Every hoist-column vertex equals its pinned position on the staff surface on repeated calls, and no other column sits on the hoist line.
  - Every z is 0 and every normal is (0, 0, 1) with unit length.
  - The fly tangent is between 55° and 65° below horizontal.
  - Each row's polyline length is within 1% of its reference width.
  - Every vertex is inside `BANNER_GRID`'s bounding radius around the hoist midpoint.
  - u and v each run monotonically from 0 to 1, with a unique value at every column and row.
  - The hoist bottom is at least 0.20 m above the right-hand grip from `ARM_RIG`.
- Structural markers (requirements 3–7): `soldier.js` assigns `geometry.boundingSphere`, uses `DynamicDrawUsage`, `MeshPhysicalMaterial`, `DoubleSide`, `sheen`, `roughnessMap`, `metalnessMap`, `alphaToCoverage`, and `alphaTest`; the colour `CanvasTexture` uses `SRGBColorSpace`, the finish texture does not, both use `ClampToEdgeWrapping` and `flipY = false`; the banner material is not `transparent`; and no `TextureLoader` or `Image` loads the banner maps.

## Out of scope

- The breeze swell and ripples, `BANNER_KEEP_OUT`, the 20-second loop, and the time parameter of `bannerShape` (`three-js-janissary-soldier-demo-11-turntable-and-banner-breeze.md`).
- The banner's normal/bump map and the figure-wide material and lighting calibration (`three-js-janissary-soldier-demo-9-procedural-materials-textures-and-finishing.md`).
- The `?view=` stills and the swatch grid (`three-js-janissary-soldier-demo-12-authoring-view-mode.md`).
- Image-based embroidery, projected reference art, or a generated texture embedded in the page.
- Simulated cloth, collision, and any second fringe or back-face mesh.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`.
- Open `demo/janus/index.html` directly from disk and compare the banner's rest silhouette with the Yusuf south view: the hoist runs along the upper staff, the fly hangs about 60° below horizontal, and the overall outline matches.
- Confirm the hoist bottom is at least 20 cm above the right hand and the hand grips bare staff.
- Inspect the face: broad gold border, crescent, star, and ornament where the south view shows them; the gold reads metallic with a tight highlight while the crimson silk keeps a soft sheen; the weave is visible up close and does not shimmer while rotating.
- Turn to the back: the same border and emblems mirrored, with no blank patch, duplicated front, or z-fighting.
- Inspect the fly and lower edges close up: individual gold threads with transparent gaps, no hard plastic edge, no flicker or sorting artifact, and a cut-out shadow.
- With the network panel open or the machine offline, confirm no request is made and no image is loaded; every asset is local.
