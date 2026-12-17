# Commit the Yusuf reference set and its provenance manifest under demo/janus/reference/

**Complexity: 4/10** — ~100-line manifest, 9 requirements, 12 scenarios (p=5.14)

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Give every later authoring step a checked-in reference set: orthographic full-body views of Yusuf on a flat chroma-green field, flat material close-ups, and a manifest that records where the generated views came from, what real-world area each close-up covers, and the landmark heights the figure proportions are read from. The three Yusuf views belong to the set in every mode and stay where they are; when no image tool exists, the manifest records a `yusuf-fallback` set instead of failing. This subplan adds authoring assets, their manifest, and structural test assertions only; it changes nothing the page renders.

## Requirements

1. `demo/janus/reference/` holds orthographic full-body views `front.png`, `right.png` (the figure's own right side toward the viewer), and `back.png` of Yusuf: a stocky, weathered olive-skinned standard-bearer in his forties with a heavy brow, a long drooping grey-flecked mustache and a short squared beard, standing with both hands on the planted crimson sanjak staff (right hand above the left), the staff foot beside his right boot, the banner hanging to his right and the battle-axe at his left hip, wearing his tall white felt börk with brass kaşıklık and faded red plume, forest green kaftan, crimson sash, dark brown şalvar, and scuffed leather boots. Each view has a flat chroma-green `#00FF00` background with even, shadowless lighting, and is a PNG at most 1024 pixels tall and at most 1 MB.

2. It also holds material close-ups `wool-green.png`, `wool-crimson.png`, `wool-brown.png`, `silk-banner.png`, `felt.png`, `leather.png`, `wood.png`, `brass.png`, and `steel.png`: each a flat, evenly lit, top-down square of one material with no perspective, covering a stated real-world field, and each a PNG at most 1024 pixels square and at most 1 MB.

3. The three Yusuf views, `agent-images/yusuf/south-generated.png`, `south-east-generated.png`, and `south-west-generated.png`, belong to the reference set in every mode: they stay where they are and are never copied.

4. `demo/janus/reference/manifest.json` records the mode, `generated` or `yusuf-fallback`.

5. The manifest records one entry per Yusuf view, `south`, `south-east`, and `south-west`, with its path relative to the manifest and its nominal turn: `0` degrees for south, `45` for south-east (the figure's front turned toward the viewer's right), and `-45` for south-west (toward the viewer's left).

6. For each generated view the manifest records its path relative to the manifest, the generator tool and model, the prompt, the Yusuf views attached as image inputs (if any), and the generation date.

7. Each close-up's field size in centimetres is recorded in the manifest beside its path.

8. The manifest records the front view's landmark heights, normalized from the sole (`0`) to the staff finial tip (`1`), the silhouette's highest point: finial tip, plume tip, börk crown, börk base, chin, shoulder, sash top, sash bottom, skirt hem, knee, boot top, plus the banner's top and lowest point.

9. When the implementer has no image-generation tool, the manifest's mode is `yusuf-fallback`: it lists the three Yusuf views, the Yusuf south view stands in as the front view (so there is no separate `front.png` either), and it lists no generated right, back, or close-up images. Every later step that needs a missing image skips that check and says so in its output rather than failing.

## Design decisions

- The figure comes from the soldier description in `agent-images/yusuf/metadata.json:4`. Each prompt repeats that description, attaches the three Yusuf views as image inputs when the tool accepts them, and adds the view, chroma-green background, even shadowless lighting, and full-body orthographic framing of requirement 1. Every prompt asks for a realistic museum-figure look rather than the sprites' pixel-art style. (requirements 1, 6)
- The turnaround is generated as one sheet with all three views and then split into `front.png`, `right.png`, and `back.png`, because one sheet keeps the views consistent better than three separate generations. The close-ups are generated one per material. (requirements 1, 2)
- The chroma-green background is used because the white felt and the figure's outline separate cleanly from it, giving the later mask extraction in `three-js-janissary-soldier-demo-4-reference-metrics-and-profile-extraction.md` one uniform field to key out; the Yusuf views keep their own near-white background. (requirement 1)
- Each close-up prompt states a square field sized so the material's weave, grain, or thread period is legible at 1024 pixels: 5 cm for the three wools, silk, and felt, 4 cm for leather, 8 cm for wood, and 3 cm for brass and steel. The manifest records exactly the number the prompt used. (requirement 2)
- Every generated image is downscaled (never upscaled) to the limits and re-encoded: figure views to at most 1024 pixels tall with their aspect ratio kept, close-ups to square at most 1024 pixels per side, all as 8-bit sRGB PNG (RGB or RGBA, no ancillary metadata), and any file still over 1 MB is downscaled further until it fits. (requirements 1, 2)
- `manifest.json` is one pretty-printed JSON object with two-space indentation, a trailing newline, and exactly five top-level members in the order `mode`, `frontView`, `views`, `closeups`, `landmarks`. Every path is a forward-slash path relative to the manifest's own directory. (requirements 4–8)
- `mode` is `generated` or `yusuf-fallback`. `frontView` is the `views` key the landmark heights were read from: `front` in `generated` mode and `south` in `yusuf-fallback`; no alias `front` entry is created in fallback mode. (requirements 4, 8, 9)
- `views` maps view names to entries that each start with `path`. It always has `south`, `south-east`, and `south-west`, whose paths point at the three full-size `agent-images/yusuf/*-generated.png` files (for example `../../../agent-images/yusuf/south-generated.png`) and which carry `turn` as an integer in degrees, positive toward the viewer's right: `0`, `45`, and `-45`. In `generated` mode it also has `front`, `right`, and `back`, whose paths are the committed files and which carry no `turn`, because their names already fix the side. (requirements 3, 5, 9)
- A generated view entry continues with `tool` and `model` (non-empty generator names; `model` repeats `tool` when the tool names no model), `prompt` (the exact prompt as one string), `inputs` (the Yusuf view names attached as image inputs in `south`, `south-east`, `south-west` order, or an empty array when none), and `date` (the generation date as `YYYY-MM-DD`). (requirement 6)
- `closeups` maps the nine material names to entries with a `path` and a positive numeric `fieldCm`, the width of the square area in centimetres. It is `{}` in `yusuf-fallback` mode. (requirements 2, 7, 9)
- `landmarks` maps thirteen camelCase names to numbers greater than 0 and at most 1: `finialTip`, `plumeTip`, `borkCrown`, `borkBase`, `chin`, `shoulder`, `sashTop`, `sashBottom`, `skirtHem`, `knee`, `bootTop`, `bannerTop`, and `bannerBottom` (ASCII spellings of börk). A landmark's height is `(sole row − landmark row) / (sole row − finial row)` measured in pixels on the front view, with the sole row at the bottom of the boots; the sole is the origin and is not itself an entry. `finialTip` is exactly 1, the eleven figure landmarks strictly decrease in the order listed, and `bannerTop` and `bannerBottom` lie below `finialTip` and above 0 with `bannerBottom` below `bannerTop`. (requirement 8)
- In `yusuf-fallback` mode the three Yusuf views alone are the reference. The south view supplies the landmark heights and silhouette widths, the other two add outlines for comparison, and because the sprites draw heads larger than adult proportion the head is sized to adult proportion later, about one-seventh of the sole-to-crown height. A tool that exists but produces an unsatisfactory image is not a fallback case: the image is regenerated until the verification below passes. (requirement 9)
- Generated images guide authoring only. Nothing generated ships to or loads in the page (see Out of scope), which keeps rendering code-only and safe to open from `file://`.
- The 125-pixel `south.png`, `south-east.png`, and `south-west.png` are downscaled copies of the same three views and add nothing the full-size images lack, so the manifest does not list them. (requirement 3)
- The reference directory is created beside the page shell delivered by `three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md`; this subplan adds no page file and changes none.

## Preserved behavior

None found. The reference set is new and `agent-images/yusuf/` is read-only input.

## Assumptions

1. The three full-size Yusuf views are 1254×1254 RGB PNGs on a near-white field drawn with "thick clean black outlines for silhouette clarity" (`agent-images/yusuf/metadata.json:4`; `file` reports `1254 x 1254, 8-bit/color RGB` for each `*-generated.png`). South faces the viewer, south-east turns the face toward the viewer's right and south-west toward the viewer's left, and in both three-quarter views the body turns much less than the head; no side or back view exists. `south.png`, `south-east.png`, and `south-west.png` are 125×125 RGBA sprite-size copies of the same three views.
2. `agent-images/yusuf/metadata.json:4` carries the period reference: "a single Janissary orta standard-bearer of the late 17th century", the stocky build, weathered olive skin, grey-flecked mustache and squared beard, shaved head under a tall white felt börk with a dented brass kaşıklık and faded red plume, the forest green kaftan, crimson sash, dark brown şalvar, scuffed boots with iron hobnails, both hands on the planted crimson silk sanjak, the battle-axe loop, the powder-flash burn, and the hard expression.

## Existing functionality

1. The three Yusuf views (`agent-images/yusuf/*-generated.png`) are reference inputs in every mode and the whole reference set in `yusuf-fallback` mode. The manifest points at them in place, so no copy is made.
2. The Vitest `server` project (`vitest.config.ts:14`, `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`) runs the extended structural test in `scripts/demo-janus.test.mjs`.

## Implementation steps

1. **Generate and commit the images.** Generate the Yusuf turnaround as one sheet (front, right side, back) on the chroma-green field, attaching the three Yusuf views when the tool accepts them, and the nine material close-ups. Split the sheet into `front.png`, `right.png`, and `back.png`, downscale and re-encode every image to the limits above, and commit them under `demo/janus/reference/`. With no image tool, commit no generated image. Run `$janissary/scripts/run.mjs check-diff`.
2. **Write the manifest.** Write `demo/janus/reference/manifest.json` with the five top-level members and the schema above: mode, front view, the three Yusuf entries with their turns, generated-view provenance, close-up field sizes, and the thirteen landmark heights read by pixel row off the front view (or the Yusuf south view in fallback mode). In fallback mode write only the three Yusuf entries, an empty `closeups`, and `frontView` `south`. Run `$janissary/scripts/run.mjs check-diff`.
3. **Extend the structural test.** Add the reference-set assertions below to `scripts/demo-janus.test.mjs`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project), reference-set group:
  - Manifest shape (requirements 4, 8): parses `demo/janus/reference/manifest.json`; asserts exactly the five top-level members; the mode is `generated` or `yusuf-fallback`.
  - Front view (requirements 8, 9): `frontView` names an existing `views` key, and is `front` in generated mode and `south` in fallback.
  - Yusuf turns (requirement 5): the three Yusuf entries exist with turns exactly `0`, `45`, and `-45`.
  - Yusuf paths (requirement 3): each resolves, relative to the manifest, to its `agent-images/yusuf/*-generated.png` file, and no image under `demo/janus/reference/` duplicates one of them.
  - Generated views (requirements 1, 6): in generated mode `front`, `right`, and `back` exist, each with non-empty `tool`, `model`, and `prompt`, `inputs` drawn only from the three Yusuf keys, and a `date` matching `YYYY-MM-DD`; in fallback mode they are absent.
  - Close-ups (requirements 2, 7): in generated mode exactly the nine material keys exist, each path resolves, and each `fieldCm` is a positive number; in fallback mode `closeups` is `{}`.
  - Landmark names and range (requirement 8): all thirteen names are present and every value is greater than 0 and at most 1, with `finialTip` exactly 1.
  - Landmark order (requirement 8): the eleven figure landmarks strictly decrease in the listed order, and `bootTop` is the lowest of them.
  - Banner landmarks (requirement 8): `bannerTop` is below `finialTip`, and `0 < bannerBottom < bannerTop`.
  - Paths and orphans (requirements 1, 2): every path in the manifest resolves, and every `.png` in `demo/janus/reference/` is listed.
  - Image limits (requirements 1, 2): each reference image is a PNG, at most 1024 pixels tall for a figure view and at most 1024 pixels per side for a close-up (read from its IHDR), and at most 1 MB.
  - Fallback set (requirement 9): in fallback mode the directory holds no PNG and the manifest lists only the three Yusuf views.

## Out of scope

- Extracting silhouette profiles from the images (`three-js-janissary-soldier-demo-4-reference-metrics-and-profile-extraction.md`).
- Baking reference widths into the figure (`three-js-janissary-soldier-demo-5-figure-foundation-lofts-and-rig.md`).
- Shipping any reference image to the page at run time.
- Using the 125-pixel Yusuf sprites as separate references.
- Adding an image-generation dependency or API key: the images are generated once by the implementer with whatever tool is at hand and committed.
- Changing `demo/janus/index.html`, `demo/janus/soldier.js`, or `demo/janus/styles.css`; this subplan adds reference assets, the manifest, and test assertions only.

## Verification

- Open each committed reference image: the three generated views show the same soldier as the Yusuf views in the same pose, on flat green with no cast shadows; the close-ups are evenly lit, top-down, and free of perspective. A mismatched outfit, a soldier who is not recognisably Yusuf, a visible floor shadow, or an angled close-up means the set must be regenerated.
- Run `file demo/janus/reference/*.png` (when generated images exist) and confirm every file is a PNG within the 1024-pixel limits, and check with `ls -l` that every file is at most 1 MB.
- Read `manifest.json` and confirm each entry's path resolves, each generated entry carries its provenance, each close-up its field size, and the landmarks match the front view from finial tip (1) down to boot top, strictly descending.
- In fallback mode, confirm the manifest is `yusuf-fallback` with only the three Yusuf views, `frontView` `south`, an empty close-up list, and no generated PNG in `demo/janus/reference/`.
- Run `$janissary/scripts/run.mjs check-diff` and confirm the structural assertions pass.
