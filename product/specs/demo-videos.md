# Demo videos

### Checking a demo script

`demo-video check <name>` reads the named demo's script before reporting any other problem. A demo name is one or more lowercase letters, digits, or hyphens and nothing else; any other name, including an empty name or one containing an underscore or a dot, prints `<name>: unknown demo` to stdout and exits non-zero without reading a script. A clean script prints exactly `<name>: ok` to stdout and exits zero. A script beginning with a UTF-8 byte-order mark is checked as the same script without the mark, so a first-line passage, Setup heading or fence opening is recognized. When the script cannot be read as a regular file, `check` prints one problem line to stdout, prints nothing to stderr, and exits non-zero:

- A missing script prints `demos/<name>/script.md: no such file`.
- A script that is a directory, a FIFO, or a symbolic link to either prints `demos/<name>/script.md: not a regular file` and returns promptly instead of crashing or hanging.
- A regular script that cannot be read prints `demos/<name>/script.md: cannot be read`.

A readable script with no spoken passage — empty, holding only holds or direction, or whose quote lines flatten to nothing — prints `script.md:1: no spoken passage` to stdout and exits non-zero, after any parser problems and before any link or executable problems.

A symbolic link to a regular file is read through the link. A failed read reports only that one line, and `check` creates and modifies nothing.

A bare link destination may contain balanced parentheses, and backslash escapes in a destination are resolved to the literal punctuation they escape, so a destination spelled with escaped parentheses is checked against the file whose name holds those parentheses themselves. The whole destination is checked against the files in the demo directory.

A link in spoken passage text is spoken as its flattened text: emphasis markers, code-span backticks and backslash escapes inside the link text contribute only their plain contents, and a nested, escaped or code-spanned closing bracket inside the link text does not end the link early, so its destination is still collected and checked.

A code span closes only at a backtick run as long as the run that opened it, so a shorter run inside the span stays in the spoken text literally and holds or links between that shorter run and the closing run are not read as holds or links. A backtick whose run has no closing run of the same length stays literal spoken text, and links and holds later on the same line are still read.

An executable script in the demo directory is a problem unless it is under the demo's top-level `data` directory, at any depth below that directory. A directory named `data` nested below another directory is not exempt, so an executable script there is still reported.

A fenced block in a script continues until a fence line with the same marker, at least as many markers as the opening fence, and nothing after the markers but trailing spaces or tabs. A shorter fence line, or a fence line carrying info text, stays inside the block, so a script may show a shorter fence example inside a longer outer fence without its contents being read as passages, holds, links or overrides. Each block's marker count is taken from its own opening fence, so a second, longer fence that follows a closed first fence is not closed by a shorter fence line inside it.

A `Setup` heading opens the span in which `Voice:` and `Model:` lines are read as overrides. A later heading at the same level as Setup or above it, with the same number of `#` marks or fewer, closes that span, while a deeper heading does not close it, so a labelled line after the closing heading is reported as outside Setup and is not read as an override.

A quote line is spoken whether or not a space follows the quote mark, after up to three leading spaces, so a quote mark directly against its words still begins spoken text.

### Pulling the demo repository

The demo repository is resolved from the repository setting when it is set, and otherwise from the project's GitHub origin. A GitHub origin without a `.git` suffix derives the demo repository from the intact repository name with `-demos` appended, while an origin whose owner or repository name contains a character other than a letter, digit, dot, underscore or hyphen gives no default. An owner made only of dots is not accepted from either source: a setting with such an owner counts as absent, so the repository is derived from the origin as if the setting were absent, and a GitHub origin with such an owner gives no default. An owner that contains dots among other characters is accepted. Updating an existing demos clone whose origin is an SSH URL for the resolved repository succeeds when the token has write access: the write check is made against the canonical HTTPS repository, and the clone's origin is rewritten to the canonical HTTPS URL before it is fetched and updated. The write check is a dry-run push, so a successful pull creates no new branch and leaves every ref on the demo repository unchanged. Before cloning or updating, the attached Playwright version is read from the nearest `package.json` walking up from the client entry, so an entry below its manifest uses that manifest's version; when no manifest is found on that walk, or the nearest manifest cannot be parsed or its `version` is missing, empty, not a string or not a version, the pull stops with `Can't read the attached Playwright version. Update Janissary, install the matching Chromium and restart.` A successful pull prints exactly one of `Cloned <owner>/<name> into demos/`, `Updated demos/ to the latest commit`, or `demos/ is already current`, followed by `Demos: <names>` in sorted order or `Demos: none` when no demo qualifies. An existing clone is fetched using the branch its upstream names, so a demos repository whose default branch is `main` updates to the `main` remote head or reports current there just as a `master` repository does.
