<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No passage case writes a quote marker with no following space, so the optional space after the marker is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `PASSAGE_MARKER` in `scripts/demo-video/script.mjs` is `/^ {0,3}> ?/`, making the space after the quote marker optional, while `PASSAGE_LINE` accepts the marker with up to three leading spaces. In `scripts/demo-video/script.test.mjs` every passage line writes the marker with a following space, including 'accepts up to three leading spaces before the quote mark', which pins the leading-space boundary at three versus four but never writes `>spoken` with no space, whose promised result is a passage containing `spoken`. Requiring the space passes every case.
Passage lines written in blockquote style without a space would be treated as ordinary direction instead of spoken text, so those lines would drop out of the narration with no problem reported unless one directly follows another passage.

