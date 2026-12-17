# Janus demo

The Janus demo is a standalone, passive Three.js showcase that a visitor opens directly from disk in a browser. It needs no server, no network, and no build at run time: the page loads only local classic scripts and a local stylesheet. The visitor watches; there are no controls, links, or focusable elements. The page fills the viewport with a canvas exposed as an image named `Rotating 3D rendering of a Janissary soldier`, over a dark studio backdrop with a corner vignette, and the document title is exactly `Janissary`.

### Loading and status

The page carries one centered status line over the backdrop, exposed as a polite live region. While the scripts and scene load it reads `Loading 3D viewer…`, using the single-character ellipsis. When the first frame renders successfully, the status line disappears.

### No JavaScript

The viewer needs JavaScript to run. When scripting is disabled, the page shows one centered sentence in place of the loading line: `This demo requires JavaScript, which is disabled in this browser.` The loading line is not left up, and the studio backdrop stays visible. When scripting is enabled, the fallback never appears.

### Failure states

A failure replaces the loading line with one exact sentence and stays visible:

- If WebGL is unavailable, or the renderer cannot start, build the scene or studio, or resize, the status line reads `This demo requires WebGL, which is unavailable in this browser.`
- If the Three.js library script or the page's own script fails to load, or the Three.js library is missing after the script runs, the status line reads `This demo could not load its 3D viewer.`

The first message wins. Once a failure has shown, a later failure changes neither the state nor the text, so a damaged library never leaves the loading line up forever and never overwrites a more specific message. A viewer failure after the first successful frame is still shown: if the hidden status line is followed by a renderer failure, for example while resizing, the line comes back with the WebGL failure sentence instead of leaving a frozen canvas unexplained.

### Viewport tracking

The canvas follows the viewport as the window changes size, using a resize observer when the browser provides one and a window resize listener when it does not. Resizing keeps the canvas filling the window without scrollbars, and a resize that fails never goes unreported: it shows the WebGL failure sentence.

### The soldier and the studio

The viewer opens on a dark museum studio: the soldier stands centred on a subtle circular turntable floor with a soft contact shadow under his boots, a warm key light casting soft shadows and a cool rim light shaping him against the charcoal-to-black backdrop.

The soldier is sculpted rather than assembled from primitives. His torso, kaftan bodice and pleated skirt, sleeves, şalvar legs, and boot shafts are smooth lofted forms with fold ridges at the pleats, the knees, the elbows, and the ankles, closed on every side, and the kaftan's back centre seam and vent lie on the skirt's outer surface, with the sash continuing around his back. He stands planted with both hands on the banner staff, right hand above left: the staff stands on the floor just outside his right boot and the left forearm crosses his body to grip below the right hand.

His proportions follow the reference silhouette. Baked profile rows set the width and depth of his head, kaftan skirt, şalvar, and boots; where the staff or banner covers one side of him, the uncovered side sets the half-width, mirrored about his centre line, and in fallback mode his head is sized to adult proportion. The page never reads the reference images or the manifest at run time.

Yusuf is finished in the round. His head is sculpted rather than a blank placeholder: blended facial planes give him a heavy overhanging brow, a nose with wings and nostrils, cheekbones, a squared jaw, ears modelled on both faces, upper and lower eyelids, a closed mouth, and a thick neck. His eyes are deep-set and layered - a full eyeball under each brow, with an iris and a smaller pupil resting proud of it - and each turns on its own pivot while the lids stay with the head. He wears a long drooping mustache of tapered locks that falls past the jaw, a short squared beard running up into the sideburns, and heavy eyebrows, with the scalp shaved at the temples and nape. Fine hair cards with tapered alpha masks soften the mustache tips, the beard edge, and the eyebrows, each fringe fading from root to tip instead of cutting a hard edge, and cast shadows that follow their fringe. Both hands are articulated around the staff: shaped palms, opposed thumbs, and four three-jointed fingers each, with knuckles, nails, scarred knuckles, a brass band at each wrist, and a powder-flash burn on the left forearm. No finger enters the staff, and every part is closed and detailed on its reverse side.

His uniform is the orta standard-bearer's. A tall white felt börk with panel seams, a rolled brim with crown folds, and a gold braid band sits over the shaved head; a banded brass kaşıklık with a decorative finial and a visible dent is clipped to its front, and a faded red plume of overlapping tapered vanes rises from it, layered front and back and softened at the edges by alpha-fringed cards. A forest green kaftan with a standing collar, cuffs folded at mid-forearm, three rows of brass-button frogging, and a gold hem trim that runs unbroken around the front and back to the vent is gathered by a crimson sash wrapped in layered bands and tied in two stacked knots at the front, its tails draped over the front of the skirt to the knee. A battle-axe hangs head-down from a leather loop at his left hip, its wooden haft brass-banded with a capped end and its steel head crescent-edged on both sides. His şalvar legs gather into a cuff band at each knee, and his knee-high boots show toe caps, heels, heel counters, back seams, side studs seated on the shafts, ankle creases, and hobnailed soles with their iron heads showing beneath the leather. The staff he grips is turned wood with a brass finial at its top, two brass tie bands above his right hand, and a brass ferrule at its foot, so both hands close on bare wood.

A slight three-quarter camera at waist-to-chest height uses a fixed 38-degree vertical field of view and fits the figure's measured bounds, so the soldier fills 80% of the constraining viewport dimension with at least 10% margin on every side in landscape and portrait alike. Resizing reframes him with no scrollbars, and the floor stays under his boots.

### Reference set

The demo is authored against a checked-in reference set of the soldier's views and material close-ups, together with a manifest that records the set's mode, where each image came from, the field each close-up covers, and the front view's landmark heights from the sole to the staff finial tip. The three supplied Yusuf views belong to the set in every mode: they are referenced where they live and never copied. In the fallback mode used when no image-generation tool is available, those three views alone are the set: the south view stands in as the front view, no generated views or close-ups are listed, and a later authoring step that needs a missing image skips that check and says so instead of failing. Only the generated views and material close-ups committed to the set stay within 1024 pixels in each dimension and 1 MB; the three Yusuf views are referenced at their source resolution, 1254 by 1254 pixels and over 1 MB, so those limits do not apply to them.

A script reads the manifest and writes a profiles file beside it: each figure view's silhouette is sampled at 64 heights as left and right extents that are fractions of the figure's own height, the front view also carries the manifest's landmark heights, and each close-up records its mean and standard deviation in CIELAB plus its dominant repeat period in millimetres when one exists. The same inputs always produce byte-identical output. A missing or malformed manifest, a listed image that does not exist or cannot be decoded, or an image with no figure silhouette stops the run with one error line naming the problem, including the manifest path and the view or close-up entry when a listed image is at fault, and no partial file is written. In fallback mode only the three Yusuf views are profiled, no close-ups are recorded, and the run prints that the generated views and material close-ups were skipped.
