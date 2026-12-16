# Three.js soldier demo

### The demo page

The Janissary soldier demo opens directly from a local file in a browser, with no server, network request, or build step. One canvas fills the window over a dark charcoal-to-black studio backdrop, with no scrollbars, and the page offers no controls: the soldier rotates on its own while the visitor watches. Apart from a centered status message, no text is shown on the page. The document title is `Janissary`, and the canvas is exposed to assistive technology as an image named `Rotating 3D rendering of a Janissary soldier`.

### The rendered soldier

The figure is a detailed Janissary soldier standing at attention: a tall white felt börk with a brass kaşıklık and a single white plume, a deep crimson kaftan over a white linen undershirt, a leather sash with a curved yatağan in a brass-trimmed scabbard at the left hip, dark blue şalvar trousers, brown knee-high boots, and a wooden-handled matchlock held upright against the right shoulder. The face carries a thick mustache, a clean-shaven chin, and short dark hair beneath the börk, and both hands have articulated fingers, the right wrapped around the matchlock. Every part is finished in the round, since the rotation shows every side.

### Studio presentation and motion

The soldier stands on a dark circular turntable floor with a soft contact shadow, lit by a warm key light with a cool rim and fill so the crimson cloth, white felt, and brass read richly. The camera holds a slight three-quarter view at about waist-to-chest height and frames the whole figure with margin, reframing on resize so nothing is cropped in landscape or narrow portrait. Only the figure turns: one full revolution every 20 seconds, with the front turning toward the viewer's right first, continuing without pause.

### Vendored library integrity

The demo's bundled 3D library is an exact pinned build whose contents are verified before the automated checks evaluate it. Any change to the bundled bytes makes the check fail first, even a change that would preserve the library's apparent version and features, so a tampered or corrupted bundle cannot pass silently.

The bundle can be rebuilt from its pinned upstream release through the project's scripted generation path. That path verifies the release against the supply-chain blocklist before downloading anything, rebuilds the bundle and its upstream license beside it, and reports the rebuilt bundle's fingerprint. A rebuild that reproduces the pinned fingerprint leaves the demo unchanged; a different fingerprint must be reviewed and re-pinned deliberately.

### Startup outcomes

If the bundled 3D viewer library fails to load, the centered message slot shows `This demo could not load its 3D viewer.` instead of staying on the loading line. If WebGL is unavailable in the browser — including when the browser's WebGL probe itself throws instead of returning a context — or the renderer fails to start, or the first frame fails to render, the slot instead shows `This demo requires WebGL, which is unavailable in this browser.` Any other startup failure, such as one while building the scene, environment, materials, figure, floor, lighting, camera, or animation timer, shows `This demo could not load its 3D viewer.` rather than claiming WebGL is unavailable, and the underlying error is written to the browser console.

The message slot is a polite live region, so assistive technology announces the change when a failure sentence replaces the loading line. When the first frame renders successfully, the message slot is hidden and the page records that the first frame has rendered, so a later script load failure does not replace the rendered scene with a failure sentence and no success announcement is expected. After that first frame, resizing the window keeps the canvas matched to the viewport and reframes the figure whether or not the browser provides a resize observer.

### Matchlock trigger placement

The matchlock's trigger guard bows outside the back edge of the wooden stock, anchored on that edge at its upper and lower ends, and the trigger protrudes from the stock into the bow. Both parts render clear of the stock profile, below the curled fingers of the hand gripping the weapon, instead of lying hidden inside the solid stock.

### Matchlock barrel seating

The matchlock's steel barrel sits half-proud along the front edge of the wooden fore-end instead of inside the solid stock, so the barrel renders along the fore-end from above the shoulder down to the lock. Its muzzle, brass bands, and stock pins line up on that same seating, the wooden ramrod lies in front of the barrel and ends at the top of the fore-end, and the brass fore-end cap rings the stock and barrel together near the top of the fore-end. The steel barrel tang lies along the back edge of the stock at the wrist instead of inside the stock.

### Weapon seating at the hands

The matchlock stock runs through the curl of the right hand: at the heights where the stock runs, the fingers wrap both sides of the stock and cross its front edge, so the weapon is gripped rather than standing beside the hand. The yatağan guard sits beside the left wrist and just ahead of the left palm, so the sword hangs at the relaxed hand instead of away from it. If a pose change moves either hand off its weapon, the automated checks fail.

### Sash back trim placement

The brass trim across the back of the sash sits on the outer surface of the middle leather wrap, slightly embedded in the leather and proud of it, so the brass cord is visible across the back of the sash instead of hidden inside the wrap tube. The trim runs across the back of the middle wrap without floating clear of the sash, and the automated checks verify its centerline reaches that surface.

### Lofted body verification

The automated checks build the clothed figure and verify its named clothing hierarchy and every lofted cloth surface, including open-front and capped forms. Every lofted surface is also pinned by name, including the linen collar, the waistband, and each boot foot, so removing one or replacing it with a non-lofted surface fails the checks. Every such surface must have finite vertex positions and indices within its vertex count, so a corrupted loft fails the checks instead of passing silently until manual rendering. Closed lofted surfaces carry continuous surface detail around their full circumference without a compressed seam strip, and capped ends carry planar surface detail across the cap instead of a single stretched row. The automated checks verify that closed seams advance texture coordinates by one radial step without wrapping backward and that every capped end spans a finite nonzero texture area, with duplicated seam normals matching so no shading crease appears. They also verify that every cap rim vertex matches its corresponding boundary-ring side-wall vertex, so a future change to loft shape or folding cannot leave a cap detached from the surface it closes. These checks do not prove real WebGL rendering or final placement, which still need manual browser inspection.

### Procedural surface detail and material response

Every surface of the soldier shows procedurally generated detail that loads with the page offline and makes no network request: the crimson kaftan and dark blue şalvar carry a visible woven cloth grain, the white linen undershirt a finer plain weave, the warm ivory felt börk and white plume a soft directional nap, the chestnut leather creases with scuffed wear, the walnut matchlock stock repeating growth rings under varnish variation, the aged brass warm highlights with darker tarnish settled in recesses, the brushed steel directional streaks, the olive skin subtle tonal variation with a distinct lip color, and the dark hair strand variation.

The material zones respond distinctly: matte, high-roughness wool and felt with a soft cloth sheen; softer rough linen; semi-matte leather with a subtle clearcoat; moderately rough skin with a light sheen; metallic brass whose tarnish controls roughness; metallic steel with lighter roughness; and varnished wood with grain variation. Crimson shadows stay modeled, white felt and plume keep their highlight detail, and brass reads metallic rather than flat. Normal-map detail makes weave threads, leather creases, growth rings, and brushed lines read as raised relief rather than recessed dents in both surface directions; automated checks pin each direction's slope, while final lighting still needs manual browser inspection. The surface appearance is deterministic, so the same surfaces appear on every reload while the figure's geometry, pose, loading and failure states, title, and accessible name stay unchanged. Automated checks confirm that each surface family's generated maps contain non-constant variation across their channels and that repeated generation reproduces identical color, roughness, and normal map data, while final rendering still needs manual browser inspection.
