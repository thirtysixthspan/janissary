<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Announce loading and failure status changes to assistive technology.

Existing Issue: The status slot is a plain div whose text is replaced for loading, WebGL-unavailable, context-loss, load-failure, and running transitions with no live-region role or aria-live attribute, so screen readers are not told when the status changes or when the viewer fails. Severity: 3/10

Existing Risk: 3/10 - A screen-reader user can miss the WebGL-unavailable or load-failure sentence entirely and wait on a page that will never become usable.

Proposal Risk: 1/10 - Adding live-region semantics fixes the announcement without changing the visual state machine, though duplicate announcements could depend on browser behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "announce demo status changes to assistive technology". In demo/yusuf/index.html add role="status" and aria-live="polite" (with aria-atomic="true" if desired) to the #status slot, keeping its data attributes, initial loading text, hidden transitions, and inline boot watchdog unchanged. Extend the page text and accessibility test in scripts/demo-yusuf.test.mjs to select the status element and assert both attributes while preserving the exact loading and failure text counts. Verify by running npm --silent run test:server -- scripts/demo-yusuf.test.mjs and checking the served page's loading, failure, and running states in the accessibility tree; existing visual status behavior must not change.


* Show the load-failure sentence instead of an endless loading line when JavaScript is disabled.

Existing Issue: The initial loading line is static markup that only the inline script and module replace, and the page has no noscript fallback, so with scripting disabled or blocked a visitor remains on "Loading 3D viewer…" forever instead of seeing the existing load-failure sentence. Severity: 3/10

Existing Risk: 2/10 - A visitor or embedded view with scripting blocked cannot tell that the viewer failed to start and may wait indefinitely.

Proposal Risk: 1/10 - The fallback adds static content only and leaves the scripted states unchanged, though a browser with CSS disabled would show both the fallback and the loading line.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "show the load-failure message when JavaScript is disabled". In demo/yusuf/index.html add a noscript fallback: a head noscript style hiding #status while scripts are off and a body noscript carrying a paragraph styled like the status slot with the exact load-failure sentence "This demo could not load its 3D viewer." Adjust the exact-text test in scripts/demo-yusuf.test.mjs so it verifies the noscript element exists and carries that sentence while still asserting the scripted loading, WebGL-unavailable, and load-failure strings appear where expected (count the new sentence accordingly). Verify with npm --silent run test:server -- scripts/demo-yusuf.test.mjs and by opening the served page with JavaScript disabled to confirm only the failure sentence is shown, then with scripting enabled to confirm loading and failure behavior is unchanged.


* Stop the canvas accessible name and description from promising rotation and drag or arrow-key controls the page does not yet provide.

Existing Issue: The canvas accessible name calls the rendering rotating and the visually hidden description tells users to drag or use arrow keys to turn and tilt the view, but the committed scene only renders a static camera view with no rotation logic, pointer handlers, or keyboard handlers. Severity: 3/10

Existing Risk: 3/10 - Assistive-technology users are told an interaction exists that does nothing, and a later change may trust the description as a completed contract rather than implementing or updating it.

Proposal Risk: 1/10 - Correcting the name and description makes the current static page truthful and leaves the later interaction work free to restore accurate text when those controls exist, though tests must be updated to the new exact copy.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "describe the current static render and omit unimplemented control instructions". In demo/yusuf/index.html change the canvas aria-label to a static-render description (for example "3D rendering of a Janissary soldier") and replace or remove the controls-description text so it no longer claims drag or arrow-key turning and tilting until those handlers exist in demo/yusuf/scene.js and demo/yusuf/main.js. Update the exact-text and accessibility assertions in scripts/demo-yusuf.test.mjs to match the new copy while keeping the loading line and both failure sentences pinned exactly. Verify with npm --silent run test:server -- scripts/demo-yusuf.test.mjs and inspect the served page accessibility tree to confirm the canvas name and description describe only present behavior.


* Add behavioral tests for the new page runtime states and startup error paths instead of matching source text.

Existing Issue: The new status controller, scene lifecycle, loader wrapper, and startup wiring implement loading, WebGL availability and renderer-construction failures, context loss and restoration, input enablement and listeners, model load failure, and the first-successful-render running transition, yet the test suite only reads HTML strings and checks that status.js source text contains identifier substrings, never importing or executing any page module. Severity: 4/10

Existing Risk: 4/10 - A state-transition regression can ship green while leaving the page stuck on loading, failing to disable input during context loss, failing to restore running after context restoration, or settling a failed model load twice.

Proposal Risk: 2/10 - Direct behavior tests with fake DOM, renderer, and loader boundaries pin every branch, though fakes can drift from real WebGL behavior and still need a served-browser check for actual rendering.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add behavioral tests for the page runtime states and startup failures". In scripts/demo-yusuf.test.mjs (or a colocated server Vitest test under scripts) import demo/yusuf/status.js and drive createStatusController with a plain fake slot carrying textContent, hidden, and matching dataset, asserting initial loading state, each show method's hidden/text/state/inputEnabled result, listener notification only on changes, and unsubscribe. Exercise demo/yusuf/scene.js and demo/yusuf/viewer.js through injectable or mocked renderer/canvas/GLTFLoader seams (or extract the lifecycle logic into a testable module) to cover supportsWebgl2 returning null, WebGLRenderer throwing, first successful frame moving to running, webglcontextlost disabling input and stopping the loop, webglcontextrestored restarting and returning to running, LoadingManager.onError rejecting loadModel once, and late errors or callbacks after settlement being ignored; also cover main.js startup catch showing the load-failure sentence and the booted event being dispatched only after required markup and status setup. Keep the existing static delivery, vendor, budget, model, and exact-text tests passing and verify with npm --silent run test:server -- scripts/demo-yusuf.test.mjs.


* Make the static-delivery validator cover every resource path and import-map scope it claims to reject.

Existing Issue: The new delivery validator reads only the import map's imports object, ignores scopes and other import-map keys, recognizes static imports only at line starts and dynamic imports only as one quoted string immediately closed by a parenthesis, ignores srcset and inline style resources, and queues every JavaScript resource as a module regardless of script type, so the same-origin demo-directory guarantee can be bypassed while its parser branches for missing mappings, unresolved specifiers, CSS imports and URLs, image resources, and map order have no fixtures. Severity: 4/10

Existing Risk: 4/10 - A later page change can load a remote URL through a scoped import map or another unscanned form, or break module loading by dropping type="module", and the delivery test still passes.

Proposal Risk: 2/10 - Validating every import-map key and resource form with negative fixtures closes the identified paths, though a hand-rolled parser remains weaker than using a real HTML/JS parser and needs maintenance as syntax grows.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "harden the static-delivery validator against unscanned resources and import-map scopes". In scripts/demo-yusuf.test.mjs, make validateDelivery reject or recursively validate import-map scopes and any unknown top-level import-map keys, detect static imports not only at line starts and dynamic imports with options or non-literal specifiers (rejecting unsupported dynamic import forms), honor the script type so only module scripts are queued as modules, and scan srcset and inline style URL references or reject them. Add scratch-copy fixtures covering a remote scoped import-map target, an import after another statement on the same line, a dynamic import with options, a classic script resource, remote CSS @import and url targets, an unresolved bare specifier, a missing import map, an invalid import-map order, and a referenced image file, asserting the specific thrown errors alongside the existing happy-path and missing-file tests. Keep the current demo/yusuf resource graph passing and verify with npm --silent run test:server -- scripts/demo-yusuf.test.mjs.


* Verify required glTF extensions against imported vendored loader modules and decoder assets instead of source-text patterns.

Existing Issue: The new required-extension check reads the loader support list and then proves Draco, KTX2/Basis, and Meshopt configuration by regular-expression matches in viewer source for setter, constructor, and decoder-path text, without requiring the loader module to be imported or vendored, without checking KTX2 transcoder or Meshopt decoder files at all, and without testing any fully configured success path or the module and decoder branches. Severity: 3/10

Existing Risk: 4/10 - A model requiring an external-decoder extension can pass the test with comments, unused text, or missing decoder assets while failing at runtime in the browser.

Proposal Risk: 2/10 - Tying each extension to the resolved delivery graph and on-disk decoder files with configured and missing fixtures closes the gap, though future loaders will need explicit configuration entries.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "validate required glTF extension loaders through the delivery graph and decoder assets". In scripts/demo-yusuf.test.mjs, change validateModelExtensions to consume the resolved module graph and require the relevant vendored loader module (DRACOLoader.js, KTX2Loader.js, and the Meshopt decoder module as applicable) to be imported from the local demo tree and all declared decoder or transcoder files to exist under demo/yusuf/vendor/three (and be covered as allowed delivery assets) instead of regular-expression matching viewer source. Keep the GLTFLoader EXTENSIONS support check and the unlisted-extension failure, and add scratch fixtures for each external-decoder extension covering a correctly configured viewer/model that passes and missing module import, missing setter call, missing decoder path, and missing decoder file cases that throw the specific error. Confirm the committed model's EXT_texture_webp requirement still passes and run npm --silent run test:server -- scripts/demo-yusuf.test.mjs.
