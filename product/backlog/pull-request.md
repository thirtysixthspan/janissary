<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Verify required glTF extensions against imported vendored loader modules and decoder assets instead of source-text patterns.

Existing Issue: The new required-extension check reads the loader support list and then proves Draco, KTX2/Basis, and Meshopt configuration by regular-expression matches in viewer source for setter, constructor, and decoder-path text, without requiring the loader module to be imported or vendored, without checking KTX2 transcoder or Meshopt decoder files at all, and without testing any fully configured success path or the module and decoder branches. Severity: 3/10

Existing Risk: 4/10 - A model requiring an external-decoder extension can pass the test with comments, unused text, or missing decoder assets while failing at runtime in the browser.

Proposal Risk: 2/10 - Tying each extension to the resolved delivery graph and on-disk decoder files with configured and missing fixtures closes the gap, though future loaders will need explicit configuration entries.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "validate required glTF extension loaders through the delivery graph and decoder assets". In scripts/demo-yusuf.test.mjs, change validateModelExtensions to consume the resolved module graph and require the relevant vendored loader module (DRACOLoader.js, KTX2Loader.js, and the Meshopt decoder module as applicable) to be imported from the local demo tree and all declared decoder or transcoder files to exist under demo/yusuf/vendor/three (and be covered as allowed delivery assets) instead of regular-expression matching viewer source. Keep the GLTFLoader EXTENSIONS support check and the unlisted-extension failure, and add scratch fixtures for each external-decoder extension covering a correctly configured viewer/model that passes and missing module import, missing setter call, missing decoder path, and missing decoder file cases that throw the specific error. Confirm the committed model's EXT_texture_webp requirement still passes and run npm --silent run test:server -- scripts/demo-yusuf.test.mjs.
