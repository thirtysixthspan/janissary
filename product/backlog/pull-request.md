<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Harden the compare script's loopback file server against malformed request paths and pin its served-file containment with a test.

Existing Issue: The static server decodes the request pathname and passes it to fs.readFile after only a lexical containment check, so a request for a path containing an encoded null byte passes containment and throws ERR_INVALID_ARG_VALUE synchronously inside the request handler, killing the compare run with an uncaught exception instead of answering 400. Severity: 3/10

Existing Risk: 2/10 - one malformed URL from any local process, or from the page being driven, aborts a long comparison run after all its rendered rows are lost, and the containment logic that protects the served tree is untested, so a later refactor could widen it without a single test failing.

Proposal Risk: 1/10 - a guard plus a direct test removes the crash and pins the boundary; the only residual is that fs.readFile follows symlinks inside the served tree, which this work would document rather than change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "harden and test the compare script's static file server". In scripts/demo-janus-compare.mjs startStaticServer, reject a decoded pathname that contains a null byte with a 400 response before touching the filesystem, keeping the existing 403 for paths that resolve outside the root, so no request can throw synchronously out of the handler. Add a Vitest case colocated in scripts/demo-janus.test.mjs that starts the server on an ephemeral port, fetches a real file under the root and expects 200, fetches an encoded ../ path that resolves outside the root and expects 403, and fetches a null-byte path and expects 400 while the process stays alive; close the server in a finally. This is the served-file allow-list that ai/guidelines/testing-practices.md requires to be pinned beside the code that applies it. Note in a comment or in the test that symlinks inside the served tree are followed.


* Share the in-page image decoding and front-view selection between the reference and comparison scripts instead of keeping a second copy of each.

Existing Issue: The comparison script adds decodePng, a near-verbatim copy of decodeImage in the reference pipeline (Image, canvas, getImageData, chunked binary string, btoa), and another copy of frontViewName, so the decode protocol now lives in two scripts that have already diverged by an alpha-only option. Severity: 2/10

Existing Risk: 2/10 - a later fix to one copy, such as chunk sizing, error wording, or channel handling, silently misses the other, and the two pipelines' outputs can drift apart without any test noticing.

Proposal Risk: 1/10 - the extraction is mechanical and both call sites keep their current behavior; the browser-dependent part remains uncovered by tests either way.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "share the in-page image decode between the reference and compare scripts". Move the page-side PNG decode into one shared module, for example scripts/demo-janus-browser.mjs, exporting decodePng(page, base64, { alpha } = {}) (alpha-only returns the alpha channel, otherwise RGBA) and frontViewName(manifest); import both from scripts/demo-janus-reference.mjs and scripts/demo-janus-compare.mjs with direct imports and no barrel, delete the local copies, and leave every call site's arguments and behavior unchanged. Keep the pure image maths in scripts/demo-janus-reference-metrics.mjs untouched. Verify with $janissary/scripts/run.mjs check-diff and by re-reading both call sites for identical behavior.


* Close the browser context the comparison run opens so its teardown matches what it acquires.

Existing Issue: compare() acquires a browser context and page, but the finally block only closes the static server and calls session.release(), which is a deliberate no-op for the attached browser, so nothing in the script closes the context it created. Severity: 2/10

Existing Risk: 2/10 - in attached-browser mode each run can leave a context and page behind in the shared browser the tab uses, and cleanup depends on connection teardown rather than on the script, contrary to the symmetric lifecycle principle.

Proposal Risk: 1/10 - closing the context in the same finally is small and local and leaves the attached browser itself untouched; only an error during close could mask the original error.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "close the comparison run's browser context". In scripts/demo-janus-compare.mjs compare(), keep the context in a variable visible to the finally block and close it there with await context.close() before awaiting session.release(), so the attached browser keeps only contexts it owned before the run; never call browser.close() for the attached browser, since scripts/docs-screenshots/browser.mjs deliberately leaves it running. Confirm the launched-browser path still closes the browser through release(), and that the contact sheet and report are written before teardown. Verify by reading the teardown order and running $janissary/scripts/run.mjs check-diff.
