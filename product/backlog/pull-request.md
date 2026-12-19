<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle parenthesized srcset descriptors without splitting them on embedded commas.

Existing Issue: parseSrcsetUrls in scripts/demo-yusuf.test.mjs skips from the end of each candidate URL to the next comma without tracking parentheses, so an HTML srcset candidate such as `<img srcset="./candidate.png (future, descriptor) 1x" alt="">` is split at the comma inside the descriptors and `descriptor)` is validated as a second local URL, contradicting the static-delivery spec's rule that a comma separates the next candidate only after the candidate's descriptors. Severity: 2/10

Existing Risk: 3/10 - Valid srcset markup using parenthesized descriptors is rejected with a misleading missing-file error and blocks legitimate demo page changes.

Proposal Risk: 1/10 - Tracking parenthesis depth while skipping descriptors is a small isolated parser change that leaves URL and data-candidate handling unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "track parentheses while parsing srcset descriptors". In scripts/demo-yusuf.test.mjs, update parseSrcsetUrls so the descriptor-skipping loop tracks `(` and `)` depth and treats a comma as the next-candidate separator only when that depth is zero, matching the HTML srcset descriptor tokenizer; keep the existing trailing-comma, whitespace, and data-URI URL parsing unchanged. Add a scratch-copy fixture in the `Yusuf demo static delivery` describe block that writes `demo/yusuf/candidate.png` in the scratch copy and inserts `<img srcset="./candidate.png (future, descriptor) 1x" alt="">`, expecting the existing `page loads image file directly: demo/yusuf/candidate.png` error rather than a missing-file error for `descriptor)`, while the existing inline data-URI, post-data-URI remote and local candidate, comma-in-URL, and remote srcset fixtures keep their current outcomes. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs`.
