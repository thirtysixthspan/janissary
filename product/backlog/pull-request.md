<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The check command crashes or hangs instead of reporting a problem when the demo script cannot be read as a regular file.
Severity: 4/10, Risk: 2/10
`runCheck` in `scripts/demo-video.mjs` checks `existsSync(scriptPath)` and prints `demos/<name>/script.md: no such file` for a missing file, but then calls `readFileSync(scriptPath, 'utf8')` with no error handling, so a `script.md` that is a directory, unreadable, deleted between the existence check and the read, or a FIFO throws an uncaught stack trace (or blocks forever on the FIFO) instead of the clean problem line every other failure gets. `scripts/demo-video.test.mjs` covers the missing script and the empty demo directory, and no case makes `script.md` a directory, unreadable, or a FIFO.
A miscreated demo directory fails the validation command with a stack trace or a hang that has to be killed, instead of a one-line problem naming the file, and a script that vanishes mid-check crashes the run that was supposed to report it.


* The check command reports ok for an empty script, a script with only holds or direction, or a script whose passages flatten to nothing.
Severity: 4/10, Risk: 3/10
`parseScript` in `scripts/demo-video/script.mjs` returns zero passages and zero problems for an empty file, a holds-only file, and blank quote lines (empty runs are dropped when clips are built), and `runCheck` in `scripts/demo-video.mjs` never inspects `parsed.passages`, printing `<name>: ok` whenever the problem lines are empty, so a placeholder or emptied `script.md` validates clean. `scripts/demo-video.test.mjs` covers a missing script and an empty demo directory, and `scripts/demo-video/script.test.mjs` has no empty-input or passageless case.
An empty or passageless script passes the gate that is supposed to validate a demo before it is built, so the failure only surfaces later as an empty narration or a build with nothing to say, with no pointer back to the empty `script.md` the check already read.


* A bare link destination containing balanced parentheses is truncated, so an existing file is reported missing.
Severity: 3/10, Risk: 2/10
`parseLinkAt` in `scripts/demo-video/script.mjs` finds the destination's closing parenthesis at the first unescaped `)`, with no depth tracking, even though `linkTextClose` in the same file tracks bracket depth for the link text, so `[x](data/a(1).md)` collects the destination `data/a(1` and `checkFiles` in `scripts/demo-video/files.mjs` reports that truncated path missing although `data/a(1).md` exists. `scripts/demo-video/script.test.mjs` covers angle destinations, titles, and plain destinations, and no case puts a parenthesis in a bare destination.
A seed file whose name contains parentheses, a common shape for exported or downloaded assets, makes `check` fail with a missing-file problem for a file that is present, and the author is sent hunting for a file the truncated destination never named.


* A closing code fence shorter than the opening fence, or carrying an info string, ends the block early and misparses nested fence examples.
Severity: 3/10, Risk: 2/10
The fence classification in `parseScript` in `scripts/demo-video/script.mjs` records only the opening fence character, so any later line starting with three or more of the same character closes the block regardless of run length or trailing info text: a four-backtick block showing a three-backtick example closes at the example's fence line, the four-backtick closer then opens a new unclosed fence, links inside the intended example are collected and checked, and following passages are swallowed as fence content, while a `spoiler` line such as ```js after code likewise ends the block for the lines after it. `scripts/demo-video/script.test.mjs` covers backtick and tilde fences and an unclosed fence, and no case uses a shorter closer, an info-tagged closer, or a nested fence example.
A demo script that shows a fence example, or closes a block with an info-tagged delimiter, gets false missing-file and unclosed-fence problems and loses the passages after the example, so `check` rejects a correctly written script and the later build would narrate from the same misparse.


* A script file saved with a UTF-8 byte-order mark loses its first line's construct, because the script parser strips carriage returns for CRLF files but not a leading byte-order mark.
Severity: 4/10, Risk: 3/10
`scripts/demo-video/script.mjs`'s `parseScript` normalizes each line by stripping a trailing carriage return, so a CRLF script parses like an LF one, but it never strips a leading U+FEFF, and `scripts/demo-video.mjs`'s `runCheck` passes the file's UTF-8 text (which retains a byte-order mark) straight to it; every line classifier is anchored at the start (`^ {0,3}>` for passages, the heading, fence and label patterns likewise), so a BOM on the first line defeats them all — exercised directly, a BOM-prefixed passage line returns no passages and no problems, so `check` still prints `ok`, while a BOM before a Setup heading leaves the heading unrecognized and flags the following `Voice:` line as outside Setup; `scripts/demo-video/script.test.mjs` covers passage, Setup and fence cases and `scripts/demo-video.test.mjs`'s clean fixture likewise, and no case feeds a leading byte-order mark.
A demo script saved by an editor that writes a byte-order mark (common with some Windows editors) silently loses a spoken first passage — or gains false Setup problems that fail `check` — so the same script passes in one editor and not another, and the missing passage surfaces only later as missing narration.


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

