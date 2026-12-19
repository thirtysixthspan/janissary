# Yusuf demo static delivery

### Same-origin resource graph

The Yusuf demo's static-delivery check follows every resource the page references: scripts, stylesheets and CSS imports or URLs, import-map targets, transitive module imports and re-exports, srcset candidates, inline style URLs, and the model URL. Every referenced target must resolve to an existing file inside the demo directory, and any target with a URL scheme or protocol-relative host, any path outside the demo directory, any empty target, and any missing file is rejected. The normal page may not load an image file directly, including through an image source, srcset, CSS URL, or inline style.

### Import-map validation

An import map must be a JSON object with only the `imports` and `scopes` keys, and any unknown top-level key is rejected. The `imports` object is required, and every mapping value in `imports` and in each `scopes` mapping must be a string. The map must map `three` to the vendored Three.js module and `three/addons/` to the vendored Three.js addons, and must precede the module script. Every scope key must resolve inside the demo directory, and every scoped mapping target is validated with the same local-target, existence, and file-or-directory rules as a top-level import mapping. Scopes are validated separately from top-level mappings so they cannot replace the required top-level mappings.

### Script and module scanning

Only module script resources and modules reached through import-map mappings or module imports are treated as modules. Static imports and re-exports are recognized anywhere in module source, including after another statement on the same line, and every specifier must resolve through the local or import-map target rules; an unresolved bare specifier is rejected. Dynamic imports are accepted only when their argument is one string literal immediately closed by the call parenthesis; a dynamic import with an options object, a non-literal specifier, or any other unsupported form is rejected. Template-literal expressions are scanned like ordinary module source, following nested template literals, braces, comments, quoted strings, and regular-expression literals; imports and unsupported dynamic import forms inside an interpolation are validated, while import-like text in raw template text is ignored. Classic script resources are checked as local resources but are not queued as modules; module-only static import or export declarations in classic script source are rejected, while dynamic imports there follow the same literal-local rules. Dropping the module type from the page's module script or placing the import map after the module script fails the delivery check.

### Preserved deliverable checks

The shipped Yusuf demo resource graph, including its vendored Three.js module graph and model URL, continues to pass validation. Existing scratch-copy failures for a missing imported vendor helper, a broken model URL, and an external runtime target remain enforced, and the vendor pin, budget, model, page-text, and status checks are unchanged.
