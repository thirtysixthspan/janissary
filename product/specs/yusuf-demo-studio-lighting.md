# Yusuf demo studio lighting

### Museum studio presentation

The Yusuf demo presents the figure in a dark museum studio: a charcoal-to-black radial backdrop behind a transparent canvas, a dark circular turntable floor with a soft contact shadow under the boots, a warm key light opposing cool fill and rim lights, and a subtle environment light that gives silk and metal reflections without washing out the dark studio. The floor, contact shadow, and lights stay fixed while the figure turns. Shadows are soft and follow the figure and banner, and tone mapping keeps the crimson, forest green, white felt, brass, and dark materials readable without colour drift, clipped highlights, or crushed shadows.

### Vignette and backdrop layers

A soft vignette sits above the transparent canvas and below the status slot, darkening the viewport corners and edges while leaving the centre and the figure at full brightness. The vignette takes no pointer input, so drags and pointer movement over the corners reach the canvas. The radial backdrop and vignette add no scrollbars, visible text, controls, or focus changes, and loading and failure messages stay readable above them.

### Environment lighting across context restoration

When the browser loses the WebGL drawing context and later restores it, the demo regenerates the studio environment lighting before drawing resumes, so the restored frame keeps the same image-based reflections and studio colour response instead of flat or dark rendering. A restored context keeps exactly one studio floor, contact shadow, and light set, and repeated losses and restorations replace the environment lighting without duplicating studio objects or retaining superseded environment maps. The context-loss message and the first-successful-draw running transition remain unchanged.
