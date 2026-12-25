<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No code-span case uses a double-backtick span containing a single backtick or an unclosed backtick, so the equal-run closing rule is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `codeSpanClose` in `scripts/demo-video/script.mjs` accepts a closing backtick run only when its length equals the opening run, and callers treat the backticks literally when no equal run closes the span. The code-span cases in `scripts/demo-video/script.test.mjs` ('flattens emphasis code links and images in passage text' with `*literal*` in a single-backtick span, and 'keeps markup inside a code span literal and uncollected') use only closed single-backtick spans; no case uses a double-backtick span containing a single backtick, whose promised text keeps the inner single backtick literal, or an unclosed backtick followed by a link or hold on the same line, whose promised result is the backtick in the text with the link or hold still collected. Closing at the first backtick run of any length passes every case.
A double-backtick span would end at the inner single backtick, leaving stray backticks and markup in the voiced text and possibly collecting a hold or link the span was meant to shield; an unclosed backtick wrongly treated as code to the end of the line would likewise swallow a real link or hold after it.


* No passage case writes a quote marker with no following space, so the optional space after the marker is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `PASSAGE_MARKER` in `scripts/demo-video/script.mjs` is `/^ {0,3}> ?/`, making the space after the quote marker optional, while `PASSAGE_LINE` accepts the marker with up to three leading spaces. In `scripts/demo-video/script.test.mjs` every passage line writes the marker with a following space, including 'accepts up to three leading spaces before the quote mark', which pins the leading-space boundary at three versus four but never writes `>spoken` with no space, whose promised result is a passage containing `spoken`. Requiring the space passes every case.
Passage lines written in blockquote style without a space would be treated as ordinary direction instead of spoken text, so those lines would drop out of the narration with no problem reported unless one directly follows another passage.

