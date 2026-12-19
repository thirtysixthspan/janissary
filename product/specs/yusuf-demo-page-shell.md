# Yusuf demo page shell and runtime states

### Loading, running, and failure states

The Yusuf demo is a standalone static page opened over HTTP. While the page and model load, one centered status slot shows `Loading 3D viewer…` in muted light sans-serif text. The first successfully rendered frame clears and hides the slot and enters the running state. The only visible text on the page is the current status message, and there are no buttons, links, focusable controls, or hint text.

When WebGL 2 is unavailable, the renderer fails to start, or the drawing context is lost, the same slot shows `This demo requires WebGL, which is unavailable in this browser.` over the studio backdrop, including when context loss happens before the first draw. Context loss prevents the browser's default loss handling so restoration can occur, stops drawing, suspends the foreground motion clock, and disables input. When the context returns, drawing restarts and the status clears and input re-enables only after a successful rendered frame.

When Three.js, the application code, the model, or a required embedded texture fails to load, the same slot shows `This demo could not load its 3D viewer.` A pre-module bootstrap catches opening the page from a `file://` URL and captures module or startup errors before the page has booted, in which case it writes the load-failure sentence instead of leaving a blank page or an endless loading line. Startup errors after boot are routed to the same failure state, and the module status controller owns every transition after boot handoff. Input is inactive during loading, failures, and context loss.

### Status announcements and no-script fallback

The status slot is a polite, atomic live region, so assistive technology announces the complete current sentence when the loading, WebGL-unavailable, drawing-context-loss, load-failure, or running transition replaces its text. The slot stays plain text, is not focusable, and lets pointer input pass through.

When scripting is disabled or blocked, a no-script style hides the initial loading slot and a no-script paragraph styled like the status slot shows `This demo could not load its 3D viewer.` as the only visible status text. The fallback adds no controls, links, or focusable elements. With scripting enabled, the fallback markup does not render and the scripted states are unchanged.

### Accessibility and document identity

The document title is exactly `Janissary`. The canvas has the accessible role image, the accessible name `Rotating 3D rendering of a Janissary soldier`, and an accessible description reading `Drag or use the arrow keys to turn and tilt the view.` The description is available to assistive technology without being visible, the page has no focusable controls, and nothing moves focus.

### Static delivery and startup ownership

The page declares its local import map before the module entry point and loads only files inside the demo directory from the same origin. The model is loaded through one declared model URL, and the viewer reports loader and loading-manager failures as the load-failure state. The page shell is a set of static files with no build step at serve time; any static HTTP server that sends JavaScript files with a JavaScript MIME type can serve it.
