# Yusuf demo studio lighting

### Museum studio presentation

The Yusuf demo presents the figure in a dark museum studio: a charcoal-to-black radial backdrop behind a transparent canvas, a dark circular turntable floor with a soft contact shadow under the boots, a warm key light opposing cool fill and rim lights, and a subtle environment light that gives silk and metal reflections without washing out the dark studio. The floor, contact shadow, and lights stay fixed while the figure turns. Shadows are soft and attached to the figure, and tone mapping keeps the crimson, forest green, white felt, brass, and dark materials readable.

### Environment lighting across context restoration

When the browser loses the WebGL drawing context and later restores it, the demo regenerates the studio environment lighting before drawing resumes, so the restored frame keeps the same image-based reflections and studio color response instead of flat or dark rendering. A restored context keeps exactly one studio floor, contact shadow, and light set, and repeated losses and restorations replace the environment lighting without duplicating studio objects or retaining superseded environment maps. The context-loss message and the first-successful-draw running transition remain unchanged.
