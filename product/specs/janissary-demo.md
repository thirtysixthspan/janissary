# Janissary Demo Page

A standalone 3D page that shows Yusuf, the Janissary orta standard-bearer from the agent images, as a figure on a slowly turning turntable in a dark studio. It isn't part of the app's interface: it's a set of static files that any local web server can serve, and it can be viewed in a desktop browser or in a page tab (see [[embedded-web-page]]).

### Opening the page

The page is served over HTTP from its own folder and loads nothing from any other host. Its tab title is `Janissary`. While the page and its model load, a centred line reads `Loading 3D viewer…` in muted text; the first rendered frame replaces it with the scene.

When the browser has no WebGL, or the renderer can't start, the centred line reads `This demo requires WebGL, which is unavailable in this browser.` When the page's scripts or the model can't load, it reads `This demo could not load its 3D viewer.` Opening the page directly from disk, with a `file://` address, isn't supported and shows the same load-failure line rather than a blank page. In every case the studio backdrop stays, and this line is the only visible text the page ever shows.

### The figure and the studio

The canvas fills the window with no scrollbars, over a charcoal-to-black backdrop with a soft vignette in the corners. Yusuf stands on a dark circular floor with a soft shadow under his boots, lit by a warm key light and cool rim lights that outline him on every side of the turn.

He's a stocky man in his early forties with a grey-flecked drooping mustache, a short squared beard, and a hard stare under heavy brows. He wears a tall white felt börk whose crown folds over and hangs down the back, with a gold braid band and a brass kaşıklık holding a faded red plume; a knee-length forest-green kaftan with a standing collar, brass-button frogging, and a skirt that parts at the front; a crimson sash knotted twice with tails to the knee; loose dark brown şalvar; and studded, hobnailed brown boots. Both hands grip the staff of a crimson silk banner bordered and embroidered in gold with a crescent, star, and ornament, and a double-bladed axe hangs head-down at his left hip. He's finished on every side.

The camera starts at about chest height, at a slight three-quarter angle, with the whole figure, the staff finial, and the banner in view. Whenever the window is resized, the view reframes so everything stays visible with a margin, at any shape of window. Turning the figure never changes the framing.

### Motion

Yusuf turns once every 20 seconds, his front turning toward the viewer's right first. Only he turns: the floor, backdrop, and lights stay fixed.

While he turns he rests in place. He breathes every 4 seconds. Once every 20 seconds he glances to his own left, holds, returns, then glances to his right and returns, his eyes leading slightly. Twice every 20 seconds his hands rock the planted staff very slightly. His feet, legs, skirt, sash, and axe stay still.

The banner waves in a gentle breeze that blows from his left toward his right, so it always streams away from his body. Ripples run from the staff out to the fly, and every 10 seconds the breeze lifts the cloth and lets it settle. The cloth stays tied to the staff and never stretches or touches him.

The resting motion and the breeze repeat exactly every 20 seconds, matching the turn, so with no input every turn looks the same. Returning to the tab after it has been in the background continues the motion without a jump.

### Turning and tilting by hand

Dragging left or right with a mouse, finger, or pen turns Yusuf with the pointer. Holding the left or right arrow key turns him at about 90 degrees a second, and a single press turns him a few degrees. A rightward drag and the right arrow both turn his front toward the viewer's right.

Dragging down or pressing the up arrow raises the camera to look down on him; dragging up or pressing the down arrow lowers it. The camera stops at about knee height and at about 40 degrees above horizontal, and it stays wherever the visitor leaves it. The whole figure and banner stay in view at both limits.

While the visitor drags or holds an arrow key, the automatic turn stops. About 3 seconds after the last input it eases back to its usual pace from wherever he was left. Breathing, glances, and the breeze carry on throughout.

The arrow keys work as soon as the page has focus, with no click first. No other key does anything, the page has no buttons or other controls, there's no zoom or pan, and the page never moves focus. The pointer shows a grab cursor over the figure and a grabbing cursor while dragging. Input does nothing while the loading or failure line is showing.

### Accessibility

The canvas is named `Rotating 3D rendering of a Janissary soldier` for assistive technology, and its description explains that dragging or the arrow keys turn him and tilt the view.

### The bundled 3D library

The page runs Three.js 0.187.0 exactly as published on npm, copied beside the page with its licence rather than installed as a project dependency. A committed record names that release, its published checksum, and a fingerprint of every copied file. The project's tests fail whenever a copied file no longer matches its fingerprint, is missing, or isn't in the record, so any change to the library has to change the record with it.
