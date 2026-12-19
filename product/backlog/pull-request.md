<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the remaining security gap in the script tokenizer that treats contextual identifiers as regex prefixes.

Existing Issue: REGEX_PREFIX_KEYWORDS in scripts/demo-yusuf.test.mjs includes of, await, and yield unconditionally, so valid same-line code such as `const of = 4; const ratio = of / 2; import('https://example.com/x.js');` is tokenized with the slash as a regex start that swallows the import instead of division, contradicting the static-delivery spec's claim that division is never mistaken for a regular-expression literal. Severity: 5/10

Existing Risk: 4/10 - A viewer or classic script using `of`, `yield`, or `await` as an ordinary identifier before division can hide a same-line external or missing import from the delivery guard and every test still passes.

Proposal Risk: 2/10 - Making contextual keywords context-sensitive closes this bypass, though the hand-written lexer still has to distinguish keyword and identifier contexts carefully.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "stop treating contextual identifiers as regex prefixes in the script tokenizer". In scripts/demo-yusuf.test.mjs, stop applying REGEX_PREFIX_KEYWORDS unconditionally to `of`, `await`, and `yield` in tokenizeScriptSource and updateIdentifier: treat `of` as the for-of keyword only inside a `for (...)` control header and as an operand-ending identifier elsewhere, and treat `await` and `yield` as prefix keywords only in async or generator contexts while classic-script uses as identifiers end an operand. Add scratch-copy fixtures in the `Yusuf demo static delivery` describe block asserting that `const of = 4; const ratio = of / 2; import('https://example.com/x.js');` in a module and `var yield = 4; var ratio = yield / 2; import('https://example.com/x.js');` in a classic resource each throw the external runtime target error, while keeping the existing control-parenthesis, block, postfix, keyword-named property, and prefix-keyword fixtures passing. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs`.


* Handle Meshopt decoder imports that follow another import from the same vendored module.

Existing Issue: importedLocalBinding in scripts/demo-yusuf.test.mjs returns the result of the first import declaration whose specifier matches the Meshopt module and stops even when that declaration has no MeshoptDecoder named binding, so a valid viewer with an earlier namespace or default import from the same module, or a semicolon-free side-effect import before the named import, is rejected as not importing MeshoptDecoder. Severity: 2/10

Existing Risk: 3/10 - A valid configured Meshopt viewer is rejected by the extension validator depending only on how its imports are split or terminated, blocking correct configuration without any real misconfiguration.

Proposal Risk: 1/10 - Continuing to later matching import declarations closes the false rejection without changing any acceptance rule for missing or wrong bindings.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "search all matching Meshopt import declarations for the named decoder binding". In scripts/demo-yusuf.test.mjs, change importedLocalBinding so a matching import declaration that yields no importedName binding does not return null immediately; keep scanning later import declarations, and bound each declaration's clause scan so it stops at a semicolon or the next import or export token instead of crossing into a following import. Add a scratch-copy fixture in the `Yusuf demo static delivery` describe block whose viewer imports the Meshopt module through an earlier `import * as MeshoptModule from 'three/addons/libs/meshopt_decoder.module.js';` and then the named `MeshoptDecoder` import and passes that binding to `.setMeshoptDecoder(...)` on the bound GLTFLoader, expecting acceptance, while the existing missing-import, wrong-binding, and no-argument fixtures keep rejecting. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs`.


* Handle parenthesized srcset descriptors without splitting them on embedded commas.

Existing Issue: parseSrcsetUrls in scripts/demo-yusuf.test.mjs skips from the end of each candidate URL to the next comma without tracking parentheses, so an HTML srcset candidate such as `<img srcset="./candidate.png (future, descriptor) 1x" alt="">` is split at the comma inside the descriptors and `descriptor)` is validated as a second local URL, contradicting the static-delivery spec's rule that a comma separates the next candidate only after the candidate's descriptors. Severity: 2/10

Existing Risk: 3/10 - Valid srcset markup using parenthesized descriptors is rejected with a misleading missing-file error and blocks legitimate demo page changes.

Proposal Risk: 1/10 - Tracking parenthesis depth while skipping descriptors is a small isolated parser change that leaves URL and data-candidate handling unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "track parentheses while parsing srcset descriptors". In scripts/demo-yusuf.test.mjs, update parseSrcsetUrls so the descriptor-skipping loop tracks `(` and `)` depth and treats a comma as the next-candidate separator only when that depth is zero, matching the HTML srcset descriptor tokenizer; keep the existing trailing-comma, whitespace, and data-URI URL parsing unchanged. Add a scratch-copy fixture in the `Yusuf demo static delivery` describe block that writes `demo/yusuf/candidate.png` in the scratch copy and inserts `<img srcset="./candidate.png (future, descriptor) 1x" alt="">`, expecting the existing `page loads image file directly: demo/yusuf/candidate.png` error rather than a missing-file error for `descriptor)`, while the existing inline data-URI, post-data-URI remote and local candidate, comma-in-URL, and remote srcset fixtures keep their current outcomes. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs`.
