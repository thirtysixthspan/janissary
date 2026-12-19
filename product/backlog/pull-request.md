<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the extension-validation functionality gap by requiring the constructed loader, its decoder or transcoder path, and its setter call to refer to the same configured loader instance.

Existing Issue: validateModelExtensions only checks that isolated token patterns for `new DRACOLoader(`, `.setDRACOLoader(`, `.setDecoderPath('./vendor/three/examples/jsm/libs/draco/')`, `new KTX2Loader(`, `.setKTX2Loader(`, `.setTranscoderPath('./vendor/three/examples/jsm/libs/basis/')`, and `.setMeshoptDecoder(` appear somewhere in viewer.js, so a path setter called on an unrelated object, a setter called with no argument or the wrong loader, or a constructed loader never passed to the GLTFLoader satisfies validation despite the model-validation spec saying the viewer passes the loader to the model loader and mismatched calls are rejected. Severity: 4/10

Existing Risk: 4/10 - A model requiring Draco, KTX2/Basis, or Meshopt can pass its fixture tests while the shipped viewer never attaches or configures the loader, failing only when such a model reaches the browser.

Proposal Risk: 2/10 - Tying the constructed identifier through the path setter to the GLTFLoader setter and adding mismatched fixtures closes the gap for valid viewer shapes, though token matching still assumes straightforward local bindings.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "tie required-extension loader configuration to the constructed loader instance". In scripts/demo-yusuf.test.mjs, replace the independent hasConstructorCall, hasMethodCall, and hasMethodCallWithStringArgument checks in validateModelExtensions with shared token helpers that identify the identifier bound to `new DRACOLoader(...)` or `new KTX2Loader(...)`, require the matching `.setDecoderPath('./vendor/three/examples/jsm/libs/draco/')` or `.setTranscoderPath('./vendor/three/examples/jsm/libs/basis/')` call on that same identifier, require `.setDRACOLoader(<identifier>)` or `.setKTX2Loader(<identifier>)` on the model loader, and for Meshopt require the imported decoder binding to be passed to `.setMeshoptDecoder(...)` (at minimum reject a missing argument). Keep the module import-edge and decoder-file existence checks and the existing unconfigured-extension error prefixes. Add scratch-copy fixtures in the Yusuf demo static delivery block where a decoder path is set on an unrelated object, where the setter is called with no argument or the wrong identifier, and where the constructor result is unused; each must throw the extension's specific unconfigured-extension error while the configured fixtures keep passing. Verify with npm run test:server -- scripts/demo-yusuf.test.mjs.


* Close the static-delivery functionality gap that splits srcset data-URI candidates on their embedded commas and rejects valid inline candidates as missing files.

Existing Issue: validateDelivery parses every srcset attribute with srcset.split(',') before applying the intended `data:` skip, so a valid inline candidate such as `srcset="data:image/png;base64,iVBORw0KGgo= 1x"` is split into `data:image/png;base64` (skipped) and `iVBORw0KGgo= 1x`, whose second piece is resolved as a missing local demo file instead of being skipped as a data URL. Severity: 2/10

Existing Risk: 2/10 - A valid data-URI or comma-containing local srcset fails delivery validation with a misleading missing-file error and blocks otherwise valid page markup.

Proposal Risk: 1/10 - Implementing proper srcset candidate splitting and a fixture fixes the validator without changing shipped files, though further srcset syntax edge cases should stay covered as the parser grows.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "parse srcset candidates without splitting data-URI commas". In scripts/demo-yusuf.test.mjs, replace the srcset.split(',') loop in validateDelivery with candidate parsing that follows the HTML srcset tokenization (split after descriptors or whitespace rather than inside a URL, and recognize a leading data: candidate before any comma), keeping the existing empty and data: skips and the `srcset <url>` error label. Add a scratch-copy fixture in the Yusuf demo static delivery block with an `<img srcset="data:image/png;base64,iVBORw0KGgo= 1x">` element that validates without error, keep the existing remote srcset and direct image-file rejection fixtures passing (including a local image candidate reaching the direct-image error), and verify with npm run test:server -- scripts/demo-yusuf.test.mjs.
