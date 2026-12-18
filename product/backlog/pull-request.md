<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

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
