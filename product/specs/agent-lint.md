# Agent lint

### Configuration file lookup

With no argument, the configuration is read from `agent-lint.config.json` in the current working directory. Naming a file with `--config` reads that file instead, resolved against the current working directory, and the files it names stay relative to the configuration file's own directory. Given `--config` more than once, the last value wins. `--config` without a path, including an empty `--config=` value, is a config error. A missing configuration file is a config error. The package directory ships no configuration file of its own, so a run with no argument from inside the package directory in this repository fails that way, while the same run from the repository root finds the repository's configuration. Configuration may be omitted only when the current working directory contains an `agent-lint.config.json`.

### Configuration

A configuration must name the files to lint as a non-empty list and must give a `rules` object; the removals list is optional. An empty `rules` object is valid and runs no rule, and a rule that is not listed in `rules` never runs, so a run can succeed having checked nothing. Keys other than the named configuration keys are ignored.

### Code in checked files

Link checking ignores text inside fenced code blocks and inline code spans, so example links shown in code are not checked as links. A link whose own text is an inline code span is still checked, because only the code span's characters are ignored and the surrounding link syntax remains. Ignoring code does not move later text: links after code keep their original line and column positions.

A fenced code block opens with at least three backticks or at least three tildes, indented by at most three spaces, and closes only on a fence of the same character at least as long with nothing after it but spaces or tabs. An unclosed fence covers the rest of the file. A tilde fence may contain backticks in the rest of its opening line.

A backtick fence does not open when the rest of the opening line after the backtick run contains another backtick. Such a line is ordinary text for inline-code handling, so a link on a following line is still checked, and a one-line example that opens and closes with three backticks around a link is handled as inline code rather than as a fence covering the lines that follow.

### Link destinations

A link or reference definition destination may be separated from the opening parenthesis, a following title or closing parenthesis, or a reference colon by spaces and at most one line break. A blank line at any of those separations ends the candidate instead, so shaped text separated by a blank line is not checked as a link or definition and produces no broken-link report. A single line break at those separations still checks the destination as before. The blank-line limit applies only to those separations: a blank line inside an angle-bracket destination or inside a title does not end the candidate.

### Checked paths outside the directory being checked

A checked path that resolves outside the directory being checked is treated as missing, even when a file with that name exists beside that directory, and it is never given a case hint for a file outside that directory. The directory being checked itself is not outside it, so a path resolving to that directory is checked as before. Outside is judged lexically, on the resolved path segments, before any existence check. A symlink inside the directory is followed by the existence walk, and its target is not judged again against the directory.

### Broken relative links

A relative link, image, or reference definition whose destination names no existing file or directory is reported at the opening bracket of the link. A destination that is an existing directory, with or without a trailing slash, is valid. Letter case must match exactly: a destination that exists only in different letter case is reported, with the correctly cased path shown alongside the destination as corrected segment by segment, keeping any leading `../` or `/` and any trailing slash. The correctly cased path is built from the stripped, decoded destination, so it shows no query, fragment, percent-encoding or backslash escapes from the destination as written.

A destination containing a `<...>`, `{{...}}`, or `${...}` placeholder is not reported, and neither is a destination with a URI scheme of two to 32 characters starting with a letter, one starting with `//`, or one starting with `#`. A query or fragment on a relative destination is ignored for the existence check but kept in the reported destination, and a destination that becomes empty once the query or fragment is removed is not reported. A percent-encoded destination is checked as its decoded path, with the raw destination kept in the report; a malformed escape is checked as written. Percent-decoding covers reserved characters as well as spaces, so a destination with an encoded ampersand or an encoded hash names the file containing that character. A backslash before a punctuation character in a destination is resolved to that character before the query and fragment are stripped, so a destination with escaped punctuation names the same file as the unescaped spelling, except that an escaped `\?` or `\#` is then stripped as the query or fragment delimiter, leaving only the text before it to check. A lone trailing backslash is kept as written.

A destination starting with a single `/` resolves from the directory being checked rather than from the containing file's directory. Any other relative destination resolves against the containing file's directory. A path that resolves outside the directory being checked is reported as missing without a case hint, as described above.

### Empty link destinations

An inline link, image, or reference definition whose destination is empty, `#`, or a placeholder is reported at the opening bracket of the link — for an image, the bracket after the `!`. The destination counts as empty, `#`, or a placeholder after trimming whitespace, so a whitespace-only destination and an empty `<>` destination count as empty. The placeholder set is case-sensitive and is exactly `TODO`, `TBD`, `FIXME`, `XXX`, `PLACEHOLDER`, and `.`. The report message carries the destination as written, without trimming, so an empty destination's message ends after the colon and space.

A destination with a real fragment, such as `#setup`, is not reported, and neither is a lowercase spelling of a placeholder word. A reference definition whose label is exactly `//` is not reported, so the `[//]: #` comment idiom passes; a reference definition with any other label is reported for such a destination, as is an inline link whose link text is `//`. Links inside fenced code blocks and inline code spans are not reported, as described under Code in checked files.

### Unclosed code fences

A fenced code block that is still open at the end of the file is reported once, at the line and column of its first backtick or tilde, past any indent of up to three spaces. A closed fence is not reported, including one whose closing fence is followed only by spaces or tabs, and a one-line code span is not a fence. Text after an unclosed fence is treated as code, as described under Code in checked files.

### Placeholder markers

An unresolved placeholder marker in prose is reported at the line and column of its first character, with the message `Unresolved placeholder: <marker>`. The reported forms are the uppercase words `TODO`, `TBD`, `FIXME`, `XXX`, and `PLACEHOLDER` as whole tokens; a bracketed insertion `[INSERT ...]` or `<INSERT ...>` whose closing bracket is on the same line; and a `{{...}}` template variable with non-empty content on one line. The words `TODO`, `TBD`, `FIXME`, and `XXX` in any letter case are also reported as a whole token immediately followed by a colon. The marker in the message is as written, without a trailing colon; for a bracketed or template marker it is the whole bracketed or templated text, brackets included. When a marker lies inside a bracketed insertion or template variable, only the outer marker is reported, once.

A lowercase or mixed-case word with no following colon is not reported, and neither is a lowercase `placeholder:`; an uppercase `PLACEHOLDER` is reported only as an uppercase word, with any following colon left as ordinary text. A marker word inside a longer token is not reported: a whole token has a neighbour on each side that is absent or is not a letter, digit, or underscore. A bracketed insertion is the literal uppercase `INSERT` immediately after `[` or `<`, so a lowercase `insert` form and a longer word such as `INSERTING` are not reported, and an empty `{{}}` is not reported, while whitespace-only content such as `{{ }}` is. A bracketed or template form with no closing bracket on its line is not reported as such, although a whole-token marker word inside it can still be reported on its own. Markers inside fenced code blocks and inline code spans are not reported, as described under Code in checked files.

### Invisible and bidirectional Unicode

An invisible or bidirectional Unicode character in the raw text of a file is reported at the line and column of the first character of its run, counting columns in UTF-16 code units. Characters inside fenced code blocks and inline code spans are reported too, because the whole raw text is scanned. Adjacent invisible characters form one run and are reported once, with a message giving their count and code points, such as `1 invisible character: U+202E` or `3 invisible characters: U+200B U+200B U+200B`; each code point is written `U+` followed by at least four uppercase hex digits, and an astral character counts as one code point. It covers bidirectional controls, zero-width characters, the word joiner, the soft hyphen, the byte-order mark, variation selectors, and the Unicode Tags block among others.

A byte-order mark at the very start of a file is not reported; the same character anywhere later, including immediately after that leading one, is reported. An invisible character inside a grapheme cluster that contains an emoji is not reported, so ZWJ emoji sequences, emoji presentation selectors, keycaps, and tag-sequence flags pass, while a zero-width joiner or variation selector after a letter is reported. There is no exemption for a linguistic use of such a character after a letter.
