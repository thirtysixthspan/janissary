# Finish the soldier with börk, sash, yatağan, and matchlock

**Complexity: 4/10** — ~500 added lines, 1 existing file edited, 5 requirements, 5 scenarios, 6 new units (p=5.19)

## Goal

Complete the rendered subject by adding the tall white felt börk with its brass kaşıklık and single white plume, the layered leather sash, the curved yatağan, and the wooden-handled matchlock tüfek, as part of the source plan `./product/plans/complete/three-js-janissary-soldier-demo.md`. This subplan depends on `three-js-janissary-soldier-demo-3-head-hands.md`, which depends on `three-js-janissary-soldier-demo-2-lofted-clothed-body.md` and, through it, on `three-js-janissary-soldier-demo-1-vendor-page-shell.md`; it adds the equipment to the second subplan's body and the third subplan's head and settled hand poses, seating every piece on the positions those subplans fixed: the matchlock vertical against the right shoulder through the curled right hand, and the yatağan at the left hip beside the relaxed left hand. With this slice the figure is the complete common soldier of the source plan; procedural textures remain for `three-js-janissary-soldier-demo-5-textures-materials.md`, and studio lighting, camera framing, and animation remain for `three-js-janissary-soldier-demo-6-lighting-camera-animation.md`.

## Requirements

1. The completed subject is a high-fidelity Janissary soldier: with this subplan's headwear, sash, and weapons added to the body, head, and hands of the earlier subplans, the figure in `demo/janus/soldier.js` is the finished soldier the source plan describes. (Source requirement 3, completion slice, explicitly shared with the second and third subplans.)
2. The equipment slice of the period appearance follows `agent-images/hakim/metadata.json`: a tall white felt börk with a brass kaşıklık holder and a single white plume, a leather sash holding a curved yatağan sword in a brass-trimmed scabbard at the left hip, and a wooden-handled matchlock tüfek held upright. (Source requirement 6, equipment slice, explicitly shared with the second subplan's clothing slice and the third subplan's face slice.)
3. The pose slice is completed: the matchlock tüfek stands vertically against the right shoulder inside the right hand's curl, and the yatağan hangs at the left hip beside the relaxed left hand, on the standing-at-attention body from the second subplan. (Source requirement 7, equipment placement slice, explicitly shared with the second and third subplans.)
4. The headwear, sash, and weapons carry their layered sub-details: the börk has panel seams, a rolled or folded crown, and a brim edge; the kaşıklık is ornate brass with a banded collar and decorative finial; the plume is built from a central quill with multiple overlapping tapered feather vanes; the sash is layered wrapped bands with a knot and hanging tail at the left hip; the yatağan has a curved blade and scabbard, brass throat and chape bands, guard, ribbed wrapped grip, pommel, and hanging straps; and the matchlock has a shaped wooden stock, banded barrel with flared muzzle, ramrod, lock plate, serpentine arm with slow-match cord, trigger, and trigger guard. (Source requirement 18, headwear, sash, and weapons slice, explicitly shared with the second subplan's clothing slice.)
5. The equipment slice is finished in the round: the plume has back-side feather vanes, the sash continues wrapped around the back, the yatağan scabbard reverse carries brass bands and suspension straps, and both sides of the matchlock carry stock shaping, bands, and fittings, with no blank or placeholder reverse side. (Source requirement 21, equipment slice, explicitly shared with the second and third subplans.)

## Design decisions

- The börk crown, plume base, kaşıklık body, and sash rolls use lathe profiles with enough radial and profile segments for smooth silhouettes, seated on the head and hair from the third subplan without covering the ears or nape hair that subplan finished.
- The yatağan blade and scabbard and the matchlock stock use beveled extruded profiles following their real curved outlines, while the sash wraps, hanging tail and tassel, plume quill and vanes, suspension straps, trigger guard, barrel, ramrod, and lock parts use tube geometry along curves and tapered small parts, grouped as named parts with the material zones the fifth subplan enriches.
- The matchlock is positioned vertically against the right shoulder so its stock passes through the right hand's posed curl from the third subplan, and the yatağan hangs at the left hip from the sash beside the relaxed left hand, so this subplan moves no earlier part and re-poses nothing.
- Börk felt, plume feather, sash and grip leather, scabbard leather, brass fittings, steel blade and barrel, and walnut stock use named plain color zones from the source palette in this slice; seeded maps for felt nap, feather variation, leather grain, wood grain, brass patina, and brushed steel are owned by `three-js-janissary-soldier-demo-5-textures-materials.md`.
- Every equipment part is detailed on front and back faces, including plume rear vanes, full sash wraps across the back, scabbard reverse bands and straps, and matchlock fittings on both sides, because the sixth subplan's rotation shows every side.

## Preserved behavior

None found. No existing demo page, Three.js page, or 3D rendering surface exists to protect, and this subplan does not modify the app's static serving in `src/serve-static.ts` (`staticFileServer` at `src/serve-static.ts:55`) or the embedded page tab in `web/src/plugins/page/PageTab.tsx`.

## Assumptions

1. The body, head, hair, ears, nape, and posed hands this subplan builds on exist only after the second and third subplans land, in the named figure hierarchy of the classic `demo/janus/soldier.js` (`demo/janus/soldier.js` at `./product/plans/complete/three-js-janissary-soldier-demo.md:45`), which the first subplan creates and the second and third subplans extend with the hierarchy, body, head, and hands.
2. Growth in that file needs no new module split for the 200-line limit: the first subplan's config block for `demo/janus/soldier.js` "turns off `max-lines`" (`./product/plans/complete/three-js-janissary-soldier-demo.md:45`), while other files still carry `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]` at `eslint.config.mjs:62`.
3. The headwear reference is `agent-images/hakim/metadata.json:4`, whose `prompt` value carries "a tall white felt börk headdress with a polished brass kaşıklık holder and a single white plume".
4. The sash and yatağan reference is `agent-images/hakim/metadata.json:4`, whose `prompt` value carries "a leather sash bound tight at the waist holding a curved yatağan sword in a brass-trimmed scabbard".
5. The matchlock reference is `agent-images/hakim/metadata.json:4`, whose `prompt` value carries "A wooden-handled matchlock tüfek rests vertically against his right shoulder."
6. The vendored Three.js global from the first subplan (`three-js-janissary-soldier-demo-1-vendor-page-shell.md`) exposes the lathe, extrude, and tube geometry constructors this slice names on the global `THREE` object, as settled by the source plan's geometry kit naming `LatheGeometry`, `ExtrudeGeometry`, and `TubeGeometry` at `./product/plans/complete/three-js-janissary-soldier-demo.md:41`.

## Existing functionality

1. The headwear, sash, and weapon groups extend the named figure hierarchy and plain material-zone pattern of the second and third subplans inside the same classic `demo/janus/soldier.js`; no new script file or module system is introduced.
2. The vendored Three.js global created by the first subplan supplies the `LatheGeometry`, `ExtrudeGeometry`, and `TubeGeometry` constructors on the global `THREE` object that this slice's builders reuse (`LatheGeometry`, `ExtrudeGeometry`, and `TubeGeometry` at `./product/plans/complete/three-js-janissary-soldier-demo.md:41`); no new npm dependency or geometry library is introduced.
3. The structural test in `scripts/demo-janus.test.mjs`, seeded by the first subplan and extended by the second and third, gains this slice's markers in place under the Vitest `server` project's include `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']` at `vitest.config.ts:14`.

## Implementation steps

1. Build the börk, kaşıklık, and plume on the third subplan's head: the tall felt börk with panel seams, rolled or folded crown, and brim edge; the ornate brass kaşıklık with banded collar and decorative finial; and the single white plume from a central quill with multiple overlapping tapered vanes finished on both faces, leaving the ears, side hair, and nape visible. Run `$janissary/scripts/run.mjs check-diff`; the tree is green and the head plus headdress render complete from front and back with no gaps at the hairline.
2. Build the sash, yatağan, and matchlock on the settled body: layered wrapped sash bands with knot, hanging tail, and tassel at the left hip continuing around the back; the curved yatağan with extruded blade and scabbard, brass throat and chape bands on both faces, guard, ribbed grip, pommel, and suspension straps hanging at the left hip beside the left hand; and the matchlock with carved stock profile seated vertically against the right shoulder through the right hand's curl, banded barrel with flared muzzle, ramrod, lock plate, serpentine with slow-match cord, trigger, and trigger guard detailed on both sides. Run `$janissary/scripts/run.mjs check-diff`; the tree is green and the complete figure renders in the standing-at-attention pose with no floating or intersecting parts.
3. Extend `scripts/demo-janus.test.mjs` with this slice's structural markers: the lathe, extrude, and tube APIs used for the börk crown and kaşıklık body, the plume quill and vanes, the sash wraps, the yatağan blade and scabbard, and the matchlock stock, barrel, and fittings; the named börk, kaşıklık, plume, sash, yatağan, and matchlock parts; and the continued absence of network-loading APIs (`fetch`, `XMLHttpRequest`, `TextureLoader`, `GLTFLoader`) in `soldier.js`. Run `$janissary/scripts/run.mjs check-diff` and confirm the tree is green and the extended test passes.

## UI design

1. **Placement and layout.** The börk and plume crown the head, the sash binds the waist over the kaftan, the yatağan hangs at the left hip, and the matchlock stands vertical at the right shoulder, all centered on the transparent canvas over the studio backdrop; lighting, floor, and measured framing arrive in the sixth subplan.
2. **Interaction.** Unchanged: passive viewing only, with no controls, pointer handlers, focusable elements, or keyboard bindings added by the equipment geometry.
3. **States.** The loading and failure status slot keeps the first subplan's behavior exactly, and normal operation still shows no visible on-page text apart from that slot.
4. **Keyboard and accessibility.** Unchanged: no key bindings, the canvas keeps the accessible name `Rotating 3D rendering of a Janissary soldier`, and the title stays `Janissary`.
5. **Visual consistency.** White felt, aged brass, chestnut leather, steel, and walnut wood read as distinct equipment materials against the crimson kaftan at normal viewing size, with the plume and weapons finished on their reverse sides; surface grain and patina arrive with the fifth subplan.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project): asserts `soldier.js` uses the lathe, extrude, and tube construction for the headdress and weapons, that the named parts (börk, kaşıklık, plume, sash, yatağan, matchlock) appear as named parts so the completed figure is not a simplified placeholder, and that no network-loading APIs (`fetch`, `XMLHttpRequest`, `TextureLoader`, `GLTFLoader`) appear.
- Manual browser verification tied to requirements 1 through 5: confirm the börk seams, crown, and brim, the banded kaşıklık with finial, and the layered plume; the sash wraps, knot, and hanging tail; the curved yatağan with brass bands, guard, ribbed grip, pommel, and straps; and the matchlock stock, barrel bands, muzzle, ramrod, lock, serpentine and cord, trigger, and guard, all seated in the standing-at-attention pose with finished reverse sides.

## Out of scope

- Any change to the body clothing of the second subplan or the head and hands of the third subplan beyond seating equipment on their settled positions.
- Seeded procedural texture maps, palette tuning, and material roughness, sheen, and clearcoat values, owned by `three-js-janissary-soldier-demo-5-textures-materials.md`.
- Studio lighting rig, turntable floor, contact shadow, measured camera framing, resize reframing, and turntable animation, owned by `three-js-janissary-soldier-demo-6-lighting-camera-animation.md`.
- Any visitor control, server route, new npm dependency, external asset, or change to the application UI, static serving, or embedded page tab.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes and the extended `scripts/demo-janus.test.mjs` passes.
- Manual, opened directly from disk with no server (for example a `file:///…/demo/janus/index.html` address bar URL): confirm the complete soldier stands at attention over the studio backdrop with no visible text apart from the status slot, with the matchlock vertical against the right shoulder gripped by the right hand and the yatağan at the left hip beside the left hand. Confirm the börk has seams and a folded crown, the kaşıklık is banded brass with a finial, the plume is layered vanes on a quill visible from front and back, the sash wraps fully around with knot and hanging tail, the yatağan shows curved blade and scabbard with brass throat and chape bands on both faces, and the matchlock shows shaped stock, banded barrel, flared muzzle, ramrod, lock plate, serpentine with cord, trigger, and guard on both sides. Any floating, intersecting, or blank-backed part fails this check.
- Confirm loading, failure, title, and accessible-name behavior from the first subplan is unchanged.
