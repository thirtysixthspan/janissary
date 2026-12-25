<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No entry case makes narration planning or pushDemos throw, so the narration and push catch printing and exit status are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: in `scripts/demo-video.mjs`, `runNarration` prints the caught error message (or `narration failed`) on stdout and returns 1 when `planNarration` throws, and `runPush` does the same (or `push failed`) when planning or `pushDemos` throws. The entry cases in `scripts/demo-video.test.mjs` cover narration success, usage and shared loading errors with ffprobe present and inherited PATH, and push success, usage and shared loading errors; the pull refusal case pins only the separate `runPull` catch. Unit cases pin the underlying throws (`planNarration` ffprobe abort in `scripts/demo-video/narration.test.mjs`, `pushDemos` failures in `scripts/demo-video/repository.test.mjs`), but no entry case hides ffprobe from PATH, breaks the push origin, or leaves push without a resolvable repository, whose promised results are the thrown message on stdout with status 1. Returning 0 or printing nothing from either catch passes every case.
A narration planning or push failure at the command line could exit 0 with no output, so a user or script treating the exit status as success would miss that no clips were planned or pushed and the waiting files never reached the demo repository.

