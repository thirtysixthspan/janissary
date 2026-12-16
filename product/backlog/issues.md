# issues

## ready

* Load assets from the same directory when `open page <path>` shows a local HTML file. A local page renders the file's own markup and inline styles only: it is fetched through its served-file reference and shown in a sandboxed `srcdoc` frame, so a stylesheet, image, font, or script referenced by a relative path beside the file does not load (`product/specs/embedded-web-page.md`, "Local pages"). Serve a local page from a route scoped to its file's directory, so relative references such as `style.css` or `img/chart.png` resolve to files in that directory or below it and nothing outside it is reachable. The route must keep the session token out of the page's own URL, so a page's scripts can never read it, and must keep the page on an origin isolated from the app. Treat it as new ingress under Architecture principles §9: confine paths with the host's containment rule, reject `..` and symlink escapes, release the directory grant when the tab closes, and test the boundary. Decide in planning whether scripts may run once the token is out of reach. Estimated complexity is medium-high because it adds an HTTP route with its own security model.

## deferred

## declined
