<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make sampleExtents scale its extents by the mask's own height instead of the fixed profile height.

Existing Issue: sampleExtents validates that a mask has any positive integer height but divides its left and right extents by the PROFILE_HEIGHT constant, so a mask that is not exactly 1024 rows tall yields silently wrong ratios. Severity: 3/10

Existing Risk: 3/10 - A future caller reusing the exported helper on a differently sized mask gets plausible-looking silhouette data with no error and no failing test to catch it.

Proposal Risk: 1/10 - The change is one divisor plus one focused test; the only way it bites is if some caller relies on the constant, and no caller passes a non-1024-row mask today.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "make sampleExtents scale by the mask height". In scripts/demo-janus-reference-metrics.mjs, sampleExtents returns extents divided by PROFILE_HEIGHT even though it accepts any mask height and documents extents "relative to figure height"; divide by mask.height instead. Leave normalizeMask and PROFILE_HEIGHT unchanged so the pipeline still normalizes to 1024 rows and demo/janus/reference/profiles.json stays byte-identical. Add a case to scripts/demo-janus-reference-metrics.test.mjs with a non-1024-row mask (for example a 10x32 mask with 16 samples and figure columns 2 to 5) asserting the extents are fractions of 32, and keep the existing trapezoid and band-repeat cases passing unchanged.


* Name the failing image when the browser cannot decode one.

Existing Issue: decodeImage rejects with the bare message "the browser could not decode it", so an undecodable listed image fails with an error line that names no file, unlike the other extraction errors, which prefix the manifest path and the view or close-up path. Severity: 2/10

Existing Risk: 2/10 - A user with one corrupt image among a dozen has to bisect the manifest by hand to find it; nothing breaks, but the failure is not actionable as printed.

Proposal Risk: 1/10 - Adding the path to the message cannot change a successful run; the only residual risk is wording drift between this line and the other error lines, which a manual check of one failure covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "name the image in a decode failure". In scripts/demo-janus-reference.mjs, the image error listener inside decodeImage rejects with "the browser could not decode it" and main prints only error.message, so the resolved file is lost by the time the line is written. Wrap the decodeImage call in extractProfiles, where job.file is known, and rethrow with a message shaped like the neighboring viewRecord and materialRecord errors, for example `${MANIFEST_PATH}: could not decode ${file}`. Keep the single-line stderr contract and the write-after-success ordering untouched so no partial demo/janus/reference/profiles.json can appear. Verify by pointing one views path at a non-PNG text file, confirming the one stderr line names it and profiles.json is unchanged, then restoring the manifest.
