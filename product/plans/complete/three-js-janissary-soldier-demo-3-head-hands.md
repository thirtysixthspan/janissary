# Model the anatomical head, face, hair, and articulated hands

**Complexity: 4/10** — ~350 added lines, 1 existing file edited, 4 requirements, 6 scenarios (p=5.03)

## Goal

Add the soldier's head, face, hair, neck, and articulated hands to the lofted clothed body, as part of the source plan `./product/plans/complete/three-js-janissary-soldier-demo.md`. This subplan depends on `three-js-janissary-soldier-demo-2-lofted-clothed-body.md` and attaches the head group and both hand groups to the figure hierarchy and wrist attachment points that subplan settled. The börk, brass kaşıklık, and plume that cover the top of the head arrive in `three-js-janissary-soldier-demo-4-headwear-weapons.md`, and the matchlock and yatağan that the hands grip and rest beside arrive in that same fourth subplan, so the right hand is curled around the vertical grip volume beside the right shoulder and the left hand rests near the left hip hilt position it will settle against.

## Requirements

1. The head and hands are anatomically detailed rather than blank geometric placeholders: the face follows `agent-images/hakim/metadata.json`'s "lean athletic build, light olive complexion... sharp cheekbones, prominent nose, thick well-groomed mustache with clean-shaven chin", with brow ridge, nose bridge and nostrils, cheekbones, jaw and chin, ears, eyelids, separate eyeballs with sclera, iris, and pupil zones, dark eyebrows, a dark mustache made of curved tapered locks, and clean-shaven chin. (Source requirement 17, head slice.)
2. Short dark hair is visible at the sides and nape beneath where the börk will sit, and the neck is defined between head and kaftan collar, with both ears and the nape finished on the reverse side. (Source requirement 17, hair slice, and source requirement 21, ears and nape slice, explicitly shared with the second subplan's body slice.)
3. Each hand has a shaped palm, a thumb, and four individual articulated fingers with three phalanges each, curled naturally with the right hand wrapped around the upright matchlock grip volume beside the right shoulder and the left hand relaxed at the side with its fingers near the yatağan hilt position by the left hip. (Source requirement 17, hands slice, and source requirement 22, hands slice, explicitly shared with the second subplan's lofted-cloth slice.)
4. The face complexion and hair follow the same period reference framing the whole figure: light olive skin at the source palette anchor `#c68b62`, dark brown short hair, and dark eyebrows and mustache against the clean-shaven chin. (Source requirement 6, face and hair slice, explicitly shared with the second and fourth subplans.)

## Design decisions

- The head is shaped from blended curved profiles rather than a plain sphere: a lathed head and face base profile, built with enough radial and profile segments for a smooth silhouette with no faceted edges, is reshaped with brow ridge, cheekbones, jaw, and chin masses, then the nose bridge and nostrils, ears, eyelids, eyebrows, mustache locks, and hair are separate named parts seated on that base, so no single primitive reads as the face. The hair is a partial shell over the sides and nape that ends at the hairline where the börk will sit in the fourth subplan, leaving both ears uncovered.
- Eyeballs are layered named parts with sclera, iris, and pupil zones under modeled eyelids, and the mustache is built from multiple curved tapered tube locks following `TubeGeometry` curves, matching the source plan's geometry kit decision for facial features.
- Hands are built per hand from a shaped palm plus a thumb and four three-phalanx fingers made from smooth-shaded tapered capsule and cylinder segments joined at knuckle angles with no faceted silhouette; the right hand's curl is posed around the vertical grip volume beside the right shoulder that the fourth subplan's matchlock stock occupies, and the left hand's relaxed curl ends near the left hip where that subplan seats the yatağan hilt. Both the grip volume and the hilt position are empty posed space in this slice: the hands reference no matchlock or yatağan geometry, so this subplan stands green on its own with no dangling reference to the fourth subplan.
- Skin, dark hair, eyebrow, mustache, and eye zones use named plain `MeshStandardMaterial` color zones in this slice; seeded skin and hair texture maps and lip color tuning are owned by `three-js-janissary-soldier-demo-5-textures-materials.md`.
- The head group attaches over the capped neck opening below the collar rim from the second subplan and the hands attach at its wrist points over the capped sleeve ends inside the cuffs, with the upper arms at the sides, the right forearm bent so the right wrist sits beside the right shoulder, and the left arm hanging straight so the left wrist sits near the left hip, so this subplan changes no body coordinates, does not re-pose that settled arms-and-forearms pose, and every later part still lands on settled positions.

## Preserved behavior

None found.

## Assumptions

1. The wrist attachment points this subplan builds on exist only after the second subplan lands, which settles that "Both wrists are named attachment points on the same figure group that the third subplan's hands and the fourth subplan's matchlock and yatağan positions reuse" (`three-js-janissary-soldier-demo-2-lofted-clothed-body.md:23`), in the classic `demo/janus/soldier.js` from the first subplan.
2. The kaftan collar this subplan seats the head and neck over is created by the second subplan's clothing-detail step, which builds the "folded collar, open lapels, and folded cuffs" (`three-js-janissary-soldier-demo-2-lofted-clothed-body.md:46`) in that same `demo/janus/soldier.js`.
3. The neck opening and sleeve ends this subplan seats its neck and hands over are capped below the collar rim and inside the cuffs, because the second subplan settles that "The kaftan-colored caps closing the neck opening and the sleeve ends sit below the collar rim and inside the cuffs" (`three-js-janissary-soldier-demo-2-lofted-clothed-body.md:23`).
4. The facial reference is `agent-images/hakim/metadata.json:4`, whose `prompt` value carries "light olive complexion", "sharp cheekbones, prominent nose, thick well-groomed mustache with clean-shaven chin per Janissary custom", and "dark brown hair cropped short beneath a tall white felt börk headdress".
5. The vendored Three.js global from the first subplan exposes the lathe, tube, and tapered-capsule construction this slice names on the global `THREE` object, matching the source plan's geometry kit at `./product/plans/complete/three-js-janissary-soldier-demo.md:41`: "`LatheGeometry` profiles with enough radial and profile segments for smooth silhouettes (börk crown, head/face base", "`TubeGeometry` along `CatmullRomCurve3` curves for the sash wraps", and "tapered capsules/cylinders plus small geometric details for limbs, articulated palms and three-phalanx fingers, facial features, eyes, ears".

## Existing functionality

1. The head and hand groups extend the named figure hierarchy established by the second subplan, attach at its settled points ("Both wrists are named attachment points on the same figure group" at `three-js-janissary-soldier-demo-2-lofted-clothed-body.md:23`), and reuse its plain material-zone pattern ("Materials in this slice are named plain `MeshStandardMaterial` color zones" at `three-js-janissary-soldier-demo-2-lofted-clothed-body.md:22`) inside the same classic `demo/janus/soldier.js`, whose `max-lines` exemption the first subplan settles ("turns off `max-lines` for that file only" at `three-js-janissary-soldier-demo-1-vendor-page-shell.md:26`) so this slice's growth needs no extraction; no new script file or module system is introduced.
2. The structural test in `scripts/demo-janus.test.mjs`, seeded by the first subplan and extended by the second, gains this slice's markers in place under the Vitest `server` project's `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']` at `vitest.config.ts:14`.

## Implementation steps

1. Build the head group over the capped neck opening below the collar rim from the second subplan: the blended-profile head base with brow ridge, nose bridge and nostrils, cheekbones, jaw and chin, ears, eyelids, layered eyeballs with sclera, iris, and pupil zones, dark eyebrows, curved tapered mustache locks, short hair at the sides and nape, and the defined neck, all as named parts with the plain skin, hair, and eye color zones. Run `$janissary/scripts/run.mjs check-diff`; the page is green and front, side, and back views show a finished head with no openings at the collar.
2. Build both hands at the second subplan's wrist points over its capped sleeve ends inside the cuffs: shaped palms, thumbs, and four articulated three-phalanx fingers per hand, with the right hand curled around the vertical grip volume beside the right shoulder and the left hand relaxed near the left hip hilt position, each finger segment seated at its knuckle with no floating or intersecting parts. Run `$janissary/scripts/run.mjs check-diff`; both hands render complete and posed against the body.
3. Extend `scripts/demo-janus.test.mjs` with this slice's structural markers: the `LatheGeometry` and `TubeGeometry` construction used for the head base and mustache locks, the named parts carrying the head, sclera, iris, pupil, eyebrow, mustache, ear, hair, neck, palm, thumb, and finger identifiers, and the continued absence of network-loading APIs in `soldier.js`. Run `$janissary/scripts/run.mjs check-diff` and confirm the extended test passes.

## UI design

1. **Placement and layout.** The head sits on the neck above the kaftan collar and the hands terminate the sleeves at the wrist points beside the right shoulder and near the left hip, all centered on the transparent canvas over the studio backdrop; the börk and weapons that complete the silhouette arrive in the fourth subplan.
2. **Interaction.** Unchanged: passive viewing only, with no controls, pointer handlers, focusable elements, or keyboard bindings added by the head or hand geometry.
3. **States.** The loading and failure status slot keeps the first subplan's behavior exactly, and normal operation still shows no visible on-page text.
4. **Keyboard and accessibility.** Unchanged: no key bindings, the canvas keeps the accessible name `Rotating 3D rendering of a Janissary soldier`, and the title stays `Janissary`.
5. **Visual consistency.** The face reads as a light-olive-skinned, mustached, clean-shaven soldier with defined features at normal viewing size, and the hands read as articulated fingers rather than mitten stubs; skin and hair surface texture arrive with the fifth subplan.

## Tests

- `scripts/demo-janus.test.mjs` (extended, Vitest `server` project via `vitest.config.ts:14`): asserts `soldier.js` uses the `LatheGeometry` and `TubeGeometry` construction for the head base and mustache locks, that the named head parts (eyeballs with sclera, iris, and pupil zones, eyebrows, mustache, ears, hair, neck) and hand parts (palm, thumb, articulated fingers) appear as named parts, and that no network-loading APIs (`fetch`, `XMLHttpRequest`, `TextureLoader`, `GLTFLoader`) appear.
- Manual browser verification tied to requirements 1 through 4: inspect the face from front and both sides for brow, nose, cheekbones, ears, eyes, eyebrows, and mustache locks; inspect the back for nape hair and finished ears; and count the palm, thumb, and four individual fingers with three segments each on both hands in their posed positions. A plain-sphere head, blank eye zones, or mitten hands fail this check.

## Out of scope

- Börk, brass kaşıklık, plume, sash, yatağan, and matchlock, owned by `three-js-janissary-soldier-demo-4-headwear-weapons.md`; this slice poses the hands for those parts but does not build them.
- Any change to the lofted clothing forms of the second subplan beyond attaching at its collar and wrist points.
- Seeded skin, hair, and lip texture maps and tuned sheen values, owned by `three-js-janissary-soldier-demo-5-textures-materials.md`.
- Studio lighting rig, turntable floor, measured camera framing, resize reframing, and turntable animation, owned by `three-js-janissary-soldier-demo-6-lighting-camera-animation.md`.
- Any visitor control, server route, new npm dependency, external asset, or change to the application UI, static serving, or embedded page tab.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes and the extended `scripts/demo-janus.test.mjs` passes.
- Manual, opened directly from disk with no server (open `demo/janus/index.html` via a `file://` URL): confirm the face reads as a light-olive-skinned soldier with defined brow ridge, nose bridge and nostrils, cheekbones, ears, eyelids, eyes with distinct sclera, iris, and pupil zones, dark eyebrows, a thick dark mustache made of several locks, a clean-shaven chin, short dark hair at the sides and nape, and a visible neck within the kaftan collar, with no blank patches from any angle. A plain-sphere head or missing facial feature fails this check.
- Confirm both hands show a shaped palm, thumb, and four articulated individual fingers with three segments each, the right hand curled around the grip volume beside the right shoulder and the left hand relaxed near the left hip, with no floating, intersecting, or coplanar parts.
- Confirm loading, failure, title, and accessible-name behavior from the first subplan is unchanged.
