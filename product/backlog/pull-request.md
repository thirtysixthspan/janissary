<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No demo-video check case uses a valid name with a digit or hyphen, a one-character name, or an invalid name distinguished only by an underscore, a dot, or emptiness.
Severity: 4/10, Risk: 3/10
This misses *Covers boundaries*: `DEMO_NAME` in `scripts/demo-video.mjs` is `/^[a-z0-9-]+$/`, so a valid name may be a single character and may contain digits and hyphens. In `scripts/demo-video.test.mjs` every valid name passed to the check subcommand is `example`, in 'prints exactly the ok line for a clean script', 'creates nothing on a clean run in the fixture' and the missing-script cases, while the invalid cases are `../secret` in 'treats a path-shaped name as an unknown demo' and `Example` in 'treats an uppercase name as an unknown demo', each expecting `<name>: unknown demo` on stdout with a nonzero status. No case passes a valid name containing a digit or hyphen or of one character, or an invalid name whose only flaw is an underscore, a dot or emptiness, so a narrowed pattern such as `/^[a-z]+$/` passes every case.
If the name pattern is narrowed to letters only, real demo names such as `getting-started` or `demo2` are reported as unknown demos even though their directories exist, and `check` fails before reading the script; a pattern requiring two or more characters likewise rejects a one-character demo name that the current pattern accepts.


* No executable-script case puts an executable under a nested data directory below the demo root, so the top-level-only data exemption is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `collectExecutableProblems` in `scripts/demo-video/files.mjs` descends into every directory except the one whose demo-relative path is exactly `data`. In `scripts/demo-video/files.test.mjs`, 'allows executable and shebang files nested under data' places executable and shebang files at `data/run.sh` and `data/deep/tool` and expects no problems, and 'flags an executable-bit file outside data' plus 'reports nested executables sorted by demo-relative path' flag `run.sh` and `a/tool.sh`; no case places an executable under a nested directory also named `data`, such as `sub/data/tool.sh`, whose promised result is a problem at that path. Skipping descent by directory name at any depth passes every case.
An executable script placed under a nested `data` directory below the demo root would escape the executable-script check, and `demo-video check` could pass a demo directory carrying a runnable script outside the top-level data directory the check is meant to confine it to.


* The Setup heading case never tests a heading above the Setup level closing the section, despite its title claiming same-or-higher closures.
Severity: 4/10, Risk: 2/10
This misses *Covers boundaries* and *Tests what its title claims*: `parseScript` in `scripts/demo-video/script.mjs` closes the Setup span when `heading.level <= setupLevel`. In `scripts/demo-video/script.test.mjs`, 'closes Setup at a heading of the same or higher level' uses `## Setup`, then `### Detail`, after which `Voice: George` is still read, then `## Demo`, after which `Model: m1` is reported outside Setup; that covers a deeper heading not closing and a same-level heading closing, but no heading above the Setup level, such as `# Appendix` after `## Setup`, whose promised result is that a following `Model:` line is outside Setup. Changing `<=` to `===` passes the case.
A top-level heading following a Setup section would fail to close it, so a `Voice:` or `Model:` line in the following section would be silently accepted as an override, and the demo would be voiced with an override the script placed outside Setup instead of the Setup one or the default.


* No passage case puts emphasis, code, an escape, or nested brackets inside link text, so the link-text flattening path is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries* and *Rejects a wrong implementation*: `flattenInline` in `scripts/demo-video/script.mjs` is called only on link inner text, and `linkTextClose` tracks nested brackets, escapes and code spans while finding the end of that text. In `scripts/demo-video/script.test.mjs`, 'flattens emphasis code links and images in passage text' and the other link cases use plain link and image text such as `linked`, `alt words` and `x`, asserted through the flattened passage text and the collected destinations; no case puts emphasis, a code span, an escaped character or a nested bracket inside link text, for example a link whose text is a filename in backticks. Returning the inner text unchanged from `flattenInline`, or closing link text at the first `]` regardless of nesting, passes every case.
Spoken text for a link whose text contains code or emphasis would retain backticks or asterisks in the passage text that gets voiced, and nested brackets in link text could truncate the link and misparse the destination that `checkFiles` then validates.


* No code-span case uses a double-backtick span containing a single backtick or an unclosed backtick, so the equal-run closing rule is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `codeSpanClose` in `scripts/demo-video/script.mjs` accepts a closing backtick run only when its length equals the opening run, and callers treat the backticks literally when no equal run closes the span. The code-span cases in `scripts/demo-video/script.test.mjs` ('flattens emphasis code links and images in passage text' with `*literal*` in a single-backtick span, and 'keeps markup inside a code span literal and uncollected') use only closed single-backtick spans; no case uses a double-backtick span containing a single backtick, whose promised text keeps the inner single backtick literal, or an unclosed backtick followed by a link or hold on the same line, whose promised result is the backtick in the text with the link or hold still collected. Closing at the first backtick run of any length passes every case.
A double-backtick span would end at the inner single backtick, leaving stray backticks and markup in the voiced text and possibly collecting a hold or link the span was meant to shield; an unclosed backtick wrongly treated as code to the end of the line would likewise swallow a real link or hold after it.


* No passage case writes a quote marker with no following space, so the optional space after the marker is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `PASSAGE_MARKER` in `scripts/demo-video/script.mjs` is `/^ {0,3}> ?/`, making the space after the quote marker optional, while `PASSAGE_LINE` accepts the marker with up to three leading spaces. In `scripts/demo-video/script.test.mjs` every passage line writes the marker with a following space, including 'accepts up to three leading spaces before the quote mark', which pins the leading-space boundary at three versus four but never writes `>spoken` with no space, whose promised result is a passage containing `spoken`. Requiring the space passes every case.
Passage lines written in blockquote style without a space would be treated as ordinary direction instead of spoken text, so those lines would drop out of the narration with no problem reported unless one directly follows another passage.

