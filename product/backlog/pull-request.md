<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the static-delivery functionality gap that splits srcset data-URI candidates on their embedded commas and rejects valid inline candidates as missing files.

Existing Issue: validateDelivery parses every srcset attribute with srcset.split(',') before applying the intended `data:` skip, so a valid inline candidate such as `srcset="data:image/png;base64,iVBORw0KGgo= 1x"` is split into `data:image/png;base64` (skipped) and `iVBORw0KGgo= 1x`, whose second piece is resolved as a missing local demo file instead of being skipped as a data URL. Severity: 2/10

Existing Risk: 2/10 - A valid data-URI or comma-containing local srcset fails delivery validation with a misleading missing-file error and blocks otherwise valid page markup.

Proposal Risk: 1/10 - Implementing proper srcset candidate splitting and a fixture fixes the validator without changing shipped files, though further srcset syntax edge cases should stay covered as the parser grows.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "parse srcset candidates without splitting data-URI commas". In scripts/demo-yusuf.test.mjs, replace the srcset.split(',') loop in validateDelivery with candidate parsing that follows the HTML srcset tokenization (split after descriptors or whitespace rather than inside a URL, and recognize a leading data: candidate before any comma), keeping the existing empty and data: skips and the `srcset <url>` error label. Add a scratch-copy fixture in the Yusuf demo static delivery block with an `<img srcset="data:image/png;base64,iVBORw0KGgo= 1x">` element that validates without error, keep the existing remote srcset and direct image-file rejection fixtures passing (including a local image candidate reaching the direct-image error), and verify with npm run test:server -- scripts/demo-yusuf.test.mjs.
