# Yusuf Demo

A standalone static showcase page renders Yusuf, a late-17th-century Janissary orta standard-bearer, as a rotating 3D figure in a dark museum studio. It is served over loopback HTTP from its own folder and loads nothing from any other host; its only dependency, Three.js, is vendored beside it at a pinned version with its upstream license. The page has no build step at serve time. Opening it directly from disk is not supported, and it says so with its load-failure message instead of showing a blank page.

### Scene

A single canvas fills the viewport with no scrollbars, over a charcoal-to-black radial backdrop. Yusuf stands centered on a subtle dark circular turntable floor with a soft contact shadow under his boots. A warm key light shapes him while cool rim and fill light outline every side of the turn, so the forest green and crimson cloth, white felt, leather and brass read richly against the dark. A soft vignette darkens the corners without dimming the figure, and it never intercepts pointer input.

Yusuf is a stocky, weathered olive-skinned man in his early 40s, with a shaved head under a tall white felt börk carrying a brass spoon-holder ornament and a faded red plume, a drooping grey-flecked mustache and a short squared beard. He wears a deep forest green kaftan with brass frogging, a crimson sash knotted twice, dark şalvar trousers and studded brown boots, and both hands grip the planted staff of a heavy crimson silk sanjak banner trimmed in gold thread. The banner's cloth is three units wide for every unit tall, and it hangs from the upper staff in gathered folds rather than extending rigidly. A battle-axe hangs from his belt. The figure is finished in the round: the back and sides are modelled too, since the turntable shows every side.

### Motion

The figure, its staff and its banner turn together about a vertical axis, completing one full turn every 20 seconds, with the front turning toward the viewer's right first. The floor, backdrop and lights stay fixed.

While turning, Yusuf rests in place. His chest rises and falls once every 4 seconds, his head glances to his own left and then his right once every 20 seconds with the eyes leading each turn, and his arms rock the planted staff very slightly twice every 20 seconds while the feet, legs, skirt, sash and axe stay still. His crimson banner keeps the position and drape the views give it while a light wind ruffles its folds, strongest toward the free edge and fading where it is tied to the staff. The wind turns with the figure, so the banner looks the same from every side. All motion repeats exactly every 20 seconds, so a recording of one loop has no visible jump.

### Taking over

Dragging left or right with the mouse, finger or pen turns Yusuf to follow the pointer, and the left and right arrow keys turn him at about 90 degrees per second while held; a single press turns him a few degrees. Dragging up or down, or pressing the up and down arrow keys, tilts the camera around him between about knee height and about 40 degrees above horizontal, so the camera never dips below the floor or passes over his head. The whole figure and banner stay framed with margin at every tilt.

While the visitor drags or holds an arrow key, the automatic turn stops. About 3 seconds after the last input it eases back up to its usual pace from wherever the visitor left the figure. The breathing, glances and banner ruffling carry on throughout, and the chosen tilt stays where it was left.

### Framing

The camera starts at about waist height at a slight three-quarter angle, with the figure filling most of the viewport height and the floor and contact shadow visible below the boots. On resize the page reframes so the whole figure, staff and banner stay visible with margin through a full turn, including in very narrow page panels. Resizing preserves the starting eye height before the visitor tilts, and preserves the chosen tilt afterwards.

### Messages and accessibility

One centered status slot sits over the backdrop. While the page and model load it reads `Loading 3D viewer…` in muted text, and the first rendered frame hides it. If WebGL is unavailable, the renderer fails to start, or the drawing context is lost, it reads `This demo requires WebGL, which is unavailable in this browser.`; a context loss ends any active input, and a successful draw after the context returns clears the message and re-enables input. If Three.js, the page code, the model or a required embedded texture fails to load, it reads `This demo could not load its 3D viewer.` Input does nothing while the loading or a failure message shows.

The browser tab title is exactly `Janissary`, and the canvas has the accessible name `Rotating 3D rendering of a Janissary soldier` plus a description telling screen-reader users that dragging or the arrow keys turn and tilt the view. There are no buttons or other on-screen controls, no zoom or pan, and no key besides the four arrows does anything. The arrow keys work as soon as the page has focus, the page never moves focus, and the pointer shows a grab cursor over the canvas and a grabbing cursor while dragging.

### Inspection

A hidden URL-parameter mode supports repeatable captures: a viewing angle, a tilt and an animation time can be selected independently, and a close-up of the face, hands or banner can be framed. A bare URL, or any invalid inspection request, gives the ordinary rotating view with working visitor controls.
