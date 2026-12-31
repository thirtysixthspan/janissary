# agent-lint

agent-lint is a small linter for Markdown files that reports relative links pointing at files or directories that do not exist, files referenced in backticks or by an execute or read instruction that do not exist, scripts named by path or by runner name that do not exist, npm scripts named in instruction files that package.json does not define, fenced code blocks that are never closed, links with empty or placeholder destinations, unresolved placeholder markers, invisible or bidirectional Unicode characters, hardcoded secrets, instructions repeated in the same file, guidance blocks duplicated across files, filler phrases in instruction files, instructions too long to absorb in one reading, instructions that restate generic advice an agent already follows, and instruction files overriding a referenced instruction file without the referenced file declaring that variation, so broken references, instructions naming files that do not exist, instructions naming scripts that do not exist, instructions naming npm scripts that package.json does not define, swallowing fences, unfinished links, leftover markers, characters no reader can see, secrets committed in agent instruction files, tokens spent re-reading an instruction the same file already gave, tokens spent maintaining separate copies of the same guidance in different files, tokens spent on phrases that add no information, tokens spent on instructions too long to absorb in one reading, tokens spent on generic advice that adds no project-specific steering, and overrides of a referenced instruction file that the referenced file does not declare are caught before they reach readers.

## Run it in this repository

From the repository root:

```bash
npm ci --prefix agent-lint
npm run lint:agents
```

The root `agent-lint.config.json` checks `ai/**/*.md` and `AGENTS.md` and excludes `ai/AGENTS_TEMPLATE.md`. All 15 rules run at `error`. `npm run lint:agents` builds the linter and exits 1 if any rule reports a finding.

## Use it stand-alone

The package is self-contained and uses Node.js built-ins plus talisman, its one runtime dependency, at runtime. Inside `agent-lint/`:

```bash
npm ci
npm run build
node dist/cli.js --config ../agent-lint.config.json
```

The `--config` argument points to the repository root configuration. `build` compiles the TypeScript sources under `src/` into `dist/`, and `dist/cli.js` is the entry point.

With no argument, the linter reads `agent-lint.config.json` in the current working directory, and the package directory ships no such file. The bare `node dist/cli.js` form therefore fails inside `agent-lint/` in this repository with a config error and exit code 2 before any file is linted. `--config` is optional only when the current working directory contains an `agent-lint.config.json`, as the preceding section's repository-root run does, or when you place your own config there. For a config elsewhere, pass `--config <path>` instead; the path resolves against the current working directory.

Naming files or globs with `--file` never requires a config file. From the repository root, after a build:

```bash
node agent-lint/dist/cli.js --file ai/tasks/example.md
node agent-lint/dist/cli.js --file 'ai/tasks/**/*.md'
node agent-lint/dist/cli.js --config ./agent-lint.config.json --file ai/tasks/example.md
node agent-lint/dist/cli.js --file ai/tasks/example.md --rule filler-phrase
```

From the repository root, each form runs with that root config's rules — the first two find `agent-lint.config.json` in the current directory, the third names it — with `--file` replacing its file list for the run. See Arguments below for resolution rules and the severities used when no config is present.

The package scripts are:

- `build` runs `tsc -p tsconfig.json` and compiles the sources to `dist/`.
- `typecheck` runs `tsc --noEmit -p tsconfig.json` and checks the types without emitting files.
- `test` runs `vitest run` and executes the package test suite.
- `lint` runs `eslint .` with the package's own ESLint configuration.

## Arguments

Three kinds of argument are accepted: `--config <path>`, `--file <pattern>`, and `--rule <rule-id>`. Any other flag or a positional argument is a config error, and the error `message` names the bad argument. `--config` without a path, `--file` without a pattern, and `--rule` without a rule id — each including its empty `=` form — are config errors. Given `--config` more than once, the last value wins; `--file` and `--rule` may each be given any number of times and every value accumulates, each `--file` value being a file path or a glob pattern and each `--rule` value a rule id.

- **No `--file`.** The linter reads `agent-lint.config.json` in the current working directory, or the file `--config` names, resolved against the current working directory. It lints the config's `files` patterns minus its `ignores`, at the config's rule severities.
- **`--file` with `--config`.** The config supplies the rules, and the `--file` patterns replace the config's `files` list for this run. Patterns resolve against the config file's directory, and config `ignores` do not remove files named with `--file`. The config file itself is still read and validated as usual.
- **`--file` with no `--config`.** If the current directory has a config, its rules and severities apply and `--file` replaces its file list. Otherwise, all registered rules run at `error`. Patterns and reported paths are relative to the current directory.

**`--rule` selection.** Naming one or more `--rule` values limits the run to those rules among the ones the run already enables — by its config when one is in play (named or found in the current directory), otherwise by the built-in defaults — in the order that config or default list enables them, with a repeated name counting once. An id this release does not know is a config error naming it. A named rule a config omits or sets to `off` does not run; naming it changes nothing there. `--rule` alone names no files: the file source still comes from `--file` patterns, or from a config — the default `agent-lint.config.json` in the current working directory when neither `--file` nor `--config` appears.

In every form, a `files` or `--file` pattern that matches no regular file is a config error naming the pattern, overlapping patterns lint a matched file once, and results are in sorted order. A pattern starting with `-` uses the `--file=<pattern>` form, as in `node dist/cli.js --file=-draft.md`.

The `files` and `ignores` globs, destinations starting with `/`, and every reported `file` path resolve against the config file's directory. In a no-config `--file` run, the current working directory takes that directory's place.

## Configuration

A config file is JSON with these keys:

```json
{
  "files": ["ai/**/*.md", "AGENTS.md"],
  "ignores": ["ai/AGENTS_TEMPLATE.md"],
  "rules": {
    "broken-relative-link": { "severity": "error" },
    "missing-task-reference": { "severity": "error" },
    "missing-script-reference": { "severity": "error" },
    "missing-package-script": { "severity": "error" },
    "unclosed-code-fence": { "severity": "error" },
    "empty-link-destination": { "severity": "error" },
    "placeholder-marker": { "severity": "error" },
    "invisible-unicode": { "severity": "error" },
    "hardcoded-secret": { "severity": "error" },
    "duplicate-instruction": { "severity": "error" },
    "duplicate-block-across-files": {
      "severity": "error",
      "minimum_files": 3,
      "minimum_words": 50,
      "minimum_shared_trigrams": 10,
      "merge_threshold": 0.55,
      "related_threshold": 0.35
    },
    "overlong-instruction": {
      "severity": "error",
      "sentence_max_words": 100,
      "list_item_max_words": 200,
      "paragraph_max_words": 400
    },
    "filler-phrase": { "severity": "error" },
    "generic-instruction": { "severity": "error" },
    "instruction-override": { "severity": "error" }
  }
}
```

- `files` is required and must be a non-empty list of strings. It is a list of glob patterns naming the files to lint. A file matched by more than one pattern is linted once, and results are in sorted order. A pattern that matches no file is a config error.
- `ignores` is optional. It is a list of glob patterns whose matches are removed from the files to lint. When `ignores` is absent, no files are removed.
- `rules` is required. It is an object mapping a rule id to an object with a required `severity` key (`"error"`, `"warn"`, or `"off"`) plus any options the rule accepts, for example `{ "severity": "warn", "minimum_files": 2 }`. Only `"error"` and `"warn"` run the rule, and `"off"` never runs it. An empty `rules` object is valid and runs no rule, so a run with an empty `rules` object lints the matched files with nothing checked and exits 0 when nothing else goes wrong. A rule absent from `rules` does not run, even when the rule exists in this release; only a rule id listed in `rules` can run. An id listed in `rules` that this release does not know is a config error. Each violation carries its rule's configured severity. A missing or invalid `severity` is a config error, an option a rule does not accept is a config error of the form `invalid option for rule "<id>": unknown option "<key>"`, and a bare severity string for any rule is a config error of the form `rule "<id>" must be configured as an object with a "severity" key, not a bare severity`. An object with only `severity` runs the rule at its defaults. Only `duplicate-block-across-files`, `overlong-instruction`, and `missing-script-reference` accept options in this release. `duplicate-block-across-files` accepts `minimum_files`, an integer of at least 2 giving the smallest number of distinct files a cluster must span to be reported, defaulting to 3; `minimum_words`, an integer of at least 3 giving the fewest words a block must contain to be considered, defaulting to 50; `minimum_shared_trigrams`, an integer of at least 1 giving the fewest distinct shared word 3-grams a variant must share with a cluster's representative to merge into it or be listed as possibly related on it, defaulting to 10; and `merge_threshold` and `related_threshold`, numbers between 0 and 1 giving the similarity at which variants merge and the similarity at which they begin to be listed as possibly related, defaulting to 0.55 and 0.35. `overlong-instruction` accepts `sentence_max_words`, a positive integer giving the most words a sentence may contain before it is reported, defaulting to 100; `list_item_max_words`, a positive integer giving the most words a list item may contain before it is reported, defaulting to 200; and `paragraph_max_words`, a positive integer giving the most words a paragraph may contain before it is reported, defaulting to 400. `missing-script-reference` accepts `extensions`, a non-empty list of extensions written with their dots, such as `[".mjs", ".sh", ".py"]`, which replaces the default list of `.mjs` and `.sh`. Each extension is a `.` followed by letters, digits, `_`, or `-`, once or more, so `.d.ts` is accepted and `.` alone or an entry holding a space is a config error. The effective `related_threshold` must not exceed the effective `merge_threshold` (each defaulting as above when not configured), though equal values are accepted and leave the possibly-related band empty; any other value is a config error.

Unknown top-level keys in the config file are ignored.

## Output format

### Standard output

Each per-file violation is written as it is found, before the next file is read, as one NDJSON JSON object per line. Cross-file findings from `duplicate-block-across-files` and `instruction-override` print after that per-file loop, once every selected file has been read. The fields, in order, are exactly `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, and `message`.

- `ruleId` is the id of the rule that reported the violation.
- `explanation` is that rule's explanation text.
- `file` is the path relative to the config file's directory, or to the current working directory in a no-config `--file` run, with `/` separators.
- `line` and `column` are 1-based and point at the reported construct: the opening `[` of a link, image, or reference definition, the first character of a referenced-path token, which is its run's first character, the first character of a script path or of a name passed to the script runner, the first character of a package script name, the first backtick or tilde of an unclosed fence, the first character of a placeholder marker, the first character of a run of invisible characters, the first character of a possible secret, the first non-blank character of a repeated instruction line, the first non-blank character of the representative block for a cross-file duplicate, the first character of a filler phrase, the first non-blank character of an overlong list item or paragraph, the first character of an overlong sentence, the first character of a generic instruction, or the first character of an override construction (the subject, for the subject construction).
- `severity` is the severity the rule runs at in this run, `"error"` or `"warn"`.
- `message` describes the violation.

Nothing else is written to standard output. There is no summary line, no array brackets, and no banner. One violation line looks like this:

```json
{"ruleId":"broken-relative-link","explanation":"A relative Markdown link must point at a file or directory that exists.","file":"main.md","line":3,"column":1,"severity":"error","message":"Link target not found: missing.md"}
```

### Standard error

A config error or an internal failure is written to standard error as one JSON object on one line, with the fields `error` and `message`. The `error` field is `"config"` or `"internal"`. One config error looks like this:

```json
{"error":"config","message":"unknown rule id \"nope\""}
```

When a matched file cannot be read, an `internal` error naming the file and the system error code is written, no further files are linted, and violations already written stay written.

## Exit codes

- `0`: no error-severity violation was found. This includes runs with warnings only.
- `1`: at least one error-severity violation was found.
- `2`: a config error or an internal failure.

## Rules

This release has fifteen rules.

### `broken-relative-link`

Explanation: A relative Markdown link must point at a file or directory that exists.

It reports:

- An inline link, image, or `[label]: destination` reference definition whose relative destination names no existing file or directory.
- A missing destination on every platform when letter case differs. Letter case is checked exactly, including on case-insensitive filesystems.
- A destination starting with `/` resolves from the config file's directory. Any other relative destination resolves against the containing file's directory.
- A `?query` or `#fragment` is stripped before the existence check, and the fragment itself is not validated.
- A percent-encoded destination is checked as its decoded path, falling back to the raw path when decoding fails.
- The message for a missing destination is `Link target not found: <target>`, with `<target>` exactly as written. The message for a case-only mismatch is `Link target not found: <target> (case differs from <on-disk>)`, with each mismatched segment rewritten in the case found on disk.
- A destination that exists as a directory, with or without a trailing slash, is valid and is not reported.
- A destination whose resolved path lies outside the config file's directory is reported with the plain `Link target not found: <target>` message, with no case-differing hint, even when a file or directory exists there. A `../` destination that re-enters the config file's directory is checked normally, and one that stays outside is not.

It does not report:

- Destinations with a URI scheme of 2–32 characters starting with a letter, such as `https:` or `mailto:`, destinations starting with `//`, and destinations starting with `#`. This includes the `[//]: #` comment idiom.
- A destination containing a `<...>`, `{{...}}`, or `${...}` placeholder.
- Links inside fenced code blocks and inline code spans. A link whose text is a code span is still checked.
- Links inside indented code blocks and HTML blocks are still checked, because only fenced code blocks and inline code spans are ignored.
- Paths in prose or backticks are checked by `missing-task-reference`.

### `missing-task-reference`

Explanation: A file referenced in backticks or by an execute or read instruction must exist.

It reports:

- A Markdown path in prose, in an inline code span, or as an argument to an execute or read instruction, extracted from the fence-masked text: fenced code is not scanned, but inline code spans are. A run's token is its prefix through the first `.md` that is not followed by a letter, digit, `_`, `-`, or `/`, so a trailing `:<line>`, `#fragment`, or sentence punctuation is excluded, and the token must contain at least one `/`.
- Each missing occurrence once, in text order, at the first character of the referenced-path token, which is its run's first character. The message is `Referenced file not found: <path as written>`.
- A token starting with `/` resolves from the config file's directory only. A `$janissary/` token resolves under the config file's directory and, when the `janissary` environment variable is set to a non-empty value, also under that variable's root as a second base. Any other token resolves first against the config file's directory and then against the containing file's directory.
- A token that exists only in different letter case, since letter case is checked exactly. The first base in that order, under the config file's directory, that mismatches supplies the hinted message `Referenced file not found: <path as written> (case differs from <on-disk path>)`, with a `$janissary/` prefix restored to the hinted path; the environment-root base supplies no hint, and a token resolving outside the config file's directory gets the plain message.

It does not report:

- Paths inside fenced code blocks; inline code spans are scanned, unlike link checking.
- A token containing a `<`, `>`, `*`, `?`, `{`, or `}` placeholder or glob character.
- A run with a URI scheme of two to 32 characters starting with a letter and then letters, digits, `+`, `-`, or `.`, or starting with `//`.
- A bare filename with no `/`.
- A link or reference-definition destination, which `broken-relative-link` checks instead. A backticked path in a link's text is not a destination and is checked here.
- A would-be report when any of the token's candidate paths relative to the config file's directory is ignored by git. A path beneath a symbolic link or inside a submodule, which git refuses to check, counts as not ignored, and the other paths are still checked. Nothing is skipped on that ground when the config file's directory is not in a git worktree or git cannot run.

### `missing-script-reference`

Explanation: A script named in an instruction file must exist.

This rule implements the "Missing referenced script file" catalogue entry in `product/research/lint-rules.md`.

It reports:

- A path ending in one of the `extensions` (default `.mjs` and `.sh`; see Configuration) that names no existing regular file, in prose, in an inline code span, or inside a fenced code block. A path that names a directory is reported. Each missing occurrence is reported once, in text order, at the path's first character, with the message `Script not found: <path as written>`. The path must contain at least one `/`, and a relative path resolves as `missing-task-reference` resolves one, including `./` and `$janissary/`.
- A name passed to `scripts/run.mjs` that names no script, in an inline code span or a fenced code block, at the name's first character, with the message `Script not found: <name as written>`. The runner's path may be in quotes of its own, as in `"$janissary/scripts/run.mjs" <name>`. The name may stand on the next line when the runner's line ends in `\`. The name runs to the end of its shell word, so `check-diff:fast` is checked whole. The lint drops trailing `.`, `,`, `:` and `!` marks so a sentence can end with a runner command. The runner keeps them. The name resolves inside the runner's own directory as `<name>.mjs`, then `<name>.sh`, then the exact name. A name that matches only a directory is reported. Names are checked whatever `extensions` lists. The runner must be the command being run: at the start of a line, code span, or comment, after an operator such as `&&` or `|`, or after words that lead into a command, such as `node`, a flag, `LOG=1`, `then`, or `xargs`. In a comment or a capitalized sentence in code, a runner directly after the word "run" counts too.
- A path or name that exists only in different letter case, with ` (case differs from <on-disk path>)` appended. For the name `Check-Diff` after `./scripts/run.mjs`, the on-disk path is `./scripts/check-diff.mjs`. A case mismatch found only under the installation root gives a plain missing-script message.
- A path that holds a quoted or escaped space, named whole and without its quotes or backslashes, such as `docs/my tools/build.mjs` for `node "docs/my tools/build.mjs"` and `my dir/x.sh` for `bash my\ dir/x.sh`. Quoted text after `-c` or `eval` is a command, so its words are checked one by one. Quoted text that isn't given to an interpreter such as `node` or `bash` could be a path or a command, as in `cp "my dir/x.sh" .` and `ssh host "node dir/x.sh"`. It is reported only when neither the whole text nor its last word names a script.

It does not report:

- A path containing a `<`, `>`, `*`, `?`, `{`, or `}` placeholder or glob character. Write an illustrative script path with a `<name>` placeholder, such as `scripts/<name>.mjs`, so it isn't taken for a real one.
- A path that runs straight into `$` or a closed `<name>` placeholder, such as `scripts/deploy.sh$SUFFIX`, `scripts/deploy.sh.<env>`, or `scripts/deploy.sh"$suffix"`. In code, one that runs into `*`, `?`, `{` or a closed bracket expression such as `[12]` is skipped too. In plain text those mark emphasis or punctuation, so the path is checked. A `>` or an unclosed `<` straight after a path is a redirect, so the path is checked there too, and so is one before two redirects such as `<in.txt >out.log`. In code, a path joined to a bracket expression before it, such as `scripts/[ab]tool/deploy.sh`, is skipped.
- A path containing `$` anywhere but in a leading `$janissary/`, or containing `~`, `=`, or `:`, such as `$root/scripts/x.mjs`, `~/x.sh`, `--log=logs/x.sh`, or `origin/master:scripts/x.mjs`.
- A path joined, within one shell word, to a quoted part or a `$(...)` substitution when the text before it in that word contains `$` or `=`, such as `"$dir"/x.sh`, `$(pwd)/x.sh`, or `--log="logs/x.sh"`. A path after an option and a space, such as `--log logs/x.sh`, is still checked, because it can't be told from a script that follows a flag. Write an output path there with a `<name>` placeholder or the `=` form.
- A path starting with `/`, such as `/tmp/install.sh`. In a command it means the root of the machine's filesystem, so whether it exists depends on the machine. `missing-task-reference` differs: it resolves a leading `/` from the config file's directory.
- A path whose extension is followed by a second suffix that starts with a letter or digit, such as `config/setup.sh.template` or `lib/index.mjs.map`, because it names a different kind of file. When `extensions` lists the longer ending too, as `.sh.template` or `.template` beside `.sh`, the whole path is checked. The defaults cover repeated endings too, such as `a/x.sh.mjs.sh`.
- The quoted path of a module import in code, as in `import { a } from './x.mjs'`, `import './x.mjs'`, `export * from './x.mjs'`, `import('./x.mjs')`, or `require('./x.mjs')`, whatever the fence's language. An import resolves from the module that holds it, and the rule can't know where that is. An `import` or `export` statement must start a line or a code span, or follow a `;`. An import on the same line and in the same span or fence as `node -e`, `-p`, `--eval`, or `--print` is still checked, because Node resolves it from the working directory. The long flags also accept `--eval=` and `--print=`. An import in plain text is still checked too.
- A bare file name with no `/`, a URL, or a link destination.
- A list of file extensions that ends in a checked one, such as `.mjs/.sh` or `.js/.mjs`, because it names no script. A path with any other part is still checked, such as `missing/.sh`.
- A path or name when git ignores any of the candidate paths it's tried at, as for `missing-task-reference`. So a relative path in a file that is itself in an ignored directory is not reported.
- A word after the runner in plain text, because names are read only in code.
- A runner command with no literal name: a bare runner, a trailing `# comment`, a flag, a quoted name, or a name that is or runs into a placeholder or `$`, in quotes or not, as in `check-"$kind"`. A name after a runner whose own path isn't literal, such as `$root/scripts/run.mjs`, `"$dir"/scripts/run.mjs`, or `"$(pwd)/scripts/run.mjs"`, or starts with `/`, such as `/opt/tool/scripts/run.mjs`, is not reported either.
- A name after a runner that is a file given to another command, as in `git add scripts/run.mjs scripts/setup.sh`. There `scripts/setup.sh` is checked as an ordinary script path. A name after a leading word the rule doesn't know, such as `sudo`, is not reported either.
- The runner's first argument as a script path, even when it is shaped like one, as in `./scripts/run.mjs e2e/session.mjs`. The runner looks it up in its own directory, so it is checked only as a runner name, and not at all in plain text, in quotes, or in any other form where no name is read.

A sentence in code that starts with the runner, such as `scripts/run.mjs is the runner`, looks the same as a runner command, so `is` is reported as a missing script. Write the sentence outside code, or put only the path in a code span.

Other paths that resolve from a module are still looked up as script paths: `vi.mock('./x.mjs')`, `new URL('./x.mjs', import.meta.url)`, a `from './x.mjs'` fragment with no `import` or `export` before it, and an import with a comment or a quoted name before `from`. Write such a path with a `<name>` placeholder. Code passed to `node -e` on a later line than the flag reads as a sample, so its imports are not reported.

The rule doesn't follow a change of directory. After `cd packages/tool`, on the same line or an earlier one, `bash scripts/setup.sh` is still looked up from the config file's directory and the containing file's directory, so it is reported even when `packages/tool/scripts/setup.sh` exists. Write the path from the repository root instead, as in `bash packages/tool/scripts/setup.sh`.

### `missing-package-script`

Explanation: An npm script named in an instruction file must exist in package.json

It reports:

- An npm script named by `npm run <name>` or `npm run-script <name>`, or by the shorthand `npm test`, `npm start`, `npm stop`, or `npm restart`, anywhere in the whole raw file text — in prose, in an inline code span, and inside a fenced code block — when the applicable `package.json` does not define it. Each missing occurrence is reported once, in text order, at the first character of the script name token, which for a shorthand is the shorthand token itself. The message is `Package script not found: <name>`. The same missing name in a second file is reported there too.
- The recognised flags `--silent`, `-s`, `--prefix <dir>`, and `--prefix=<dir>` before `run`, `run-script`, or a shorthand, in any sequence, mixture, or repetition; when `--prefix` appears more than once the last value wins. With no prefix the applicable manifest is the `package.json` under the config file's directory; a relative prefix resolves against that directory and an absolute prefix is used as written, with the resolved path normalised. Membership is exact: a differently cased name is reported against a differently cased script, and a `scripts` key counts as defined whatever its value.
- A name built from the leading run of letters, digits, `_`, `:`, and `-` characters in the name token, with exactly one trailing colon stripped, so `npm run build:` names `build` and `npm run build::` names `build:`. A following character outside that set ends the name, and arguments after the name are ignored.
- Every matched name against a usable manifest with no `scripts` object — `scripts` absent, null, or not an object — because that manifest defines no scripts. Each resolved manifest path is loaded at most once per process and the cached result is reused for the rest of the process, even if the file is rewritten, created, or repaired in between, but the cache never suppresses a per-file report.

It does not report:

- A name the applicable `package.json` defines, in prose, in an inline code span, or inside a fenced code block.
- `npm run env` or `npm run env:`, because `env` is npm's special built-in script. `envx` is checked as an ordinary name.
- An npm builtin such as `npm ci`, `npm install`, `npm audit`, or `npm view`: only the `run`/`run-script` and shorthand forms are matched, and a token following a builtin is never taken as a name, recognised flags before a builtin included. The aliases `rum` and `urn` for `run-script` and `t` and `tst` for `test` do not match, and neither does a shorthand whose leading name run is not exactly one of the four words, such as `npm tester`.
- An `npx`, `pnpm`, `yarn`, or `bun` form, because only a literal `npm` token of its own is matched: a preceding letter, digit, `_`, `-`, `.`, or `/` prevents a match, so `xnpm run <name>`, `npmrc`, and `/usr/bin/npm run <name>` produce nothing. Matching is case-sensitive, and the tokens of one invocation are separated by spaces or tabs on a single line, so `npm RUN build` and an invocation split across a line break do not match.
- A bare `npm run` or `npm run-script` with no name token on the line, a name token whose first character is `-` or outside the name characters, or a token that stripping one trailing colon leaves empty. The space spelling of `--prefix` consumes the next same-line token literally as its value, so `npm --prefix run missing` produces nothing.
- An invocation preceded by any other dash-prefixed token, such as `--loglevel=info`, `-q`, `-C`, `-w`, `--workspace=<name>`, `--silentx`, or `--s`, even when a prefix was already captured; the attempt ends at that token and a later genuine invocation is still found. A bare `--prefix` with no following same-line token and an empty `--prefix=` likewise match nothing.
- Anything against a manifest that cannot be used — missing or unreadable, invalid or empty JSON, or a top level that is not an object — because that signals no report for the invocation and writes no diagnostic.

### `unclosed-code-fence`

Explanation: Every fenced code block must be closed.

It reports:

- A top-level fenced code block that is still open at the end of the file, once, at the line and column of its first backtick or tilde, past any indent of up to three spaces.
- The message is `Code fence is never closed; the rest of the file is treated as code`.
- Text after an unclosed fence is treated as code by the other rules, so fixing the fence also restores checking of that text.

It does not report:

- A closed fence, including one whose closing fence is followed only by spaces or tabs.
- A three-backtick one-line code span, which is inline code rather than a fence.

### `empty-link-destination`

Explanation: A Markdown link must have a real destination.

It reports:

- An inline link, image, or `[label]: destination` reference definition whose destination, after trimming whitespace, is empty — including a whitespace-only destination and an empty `<>` destination — is `#`, or is case-sensitively exactly one of `TODO`, `TBD`, `FIXME`, `XXX`, `PLACEHOLDER`, or `.`.
- The report is at the opening `[` of the link, image, or reference definition; for an image, that is the `[` after the `!`, not the `!` itself.
- The message is `Link destination is empty or a placeholder: <destination>`, with `<destination>` exactly as parsed, without trimming. An empty destination therefore leaves nothing after the colon and space.

It does not report:

- A destination with a real fragment, such as `#setup`, or a lowercase spelling of a placeholder word, such as `todo`.
- A reference definition whose label is exactly `//`, so the `[//]: # (comment)` idiom passes. A reference definition with any other label is reported, as is an inline link whose link text is `//`, such as `[//](#)`.
- Links inside fenced code blocks and inline code spans. A link whose text is a code span is still checked, because only the code span's characters are ignored.

### `placeholder-marker`

Explanation: Instruction files must not contain unresolved placeholder markers.

It reports:

- The uppercase words `TODO`, `TBD`, `FIXME`, `XXX`, and `PLACEHOLDER` as whole tokens; a bracketed insertion `[INSERT ...]` or `<INSERT ...>` whose closing bracket is on the same line; and a `{{...}}` template variable with non-empty content on one line, where whitespace-only content counts as non-empty.
- `TODO`, `TBD`, `FIXME`, or `XXX` in any letter case as a whole token immediately followed by `:`, such as `todo:` or `Todo:`. `PLACEHOLDER` has no colon form, so only its uppercase form is reported.
- Each occurrence once, in text order, at the line and column of its first character, with the message `Unresolved placeholder: <marker>`. The marker is as written, without a trailing colon; for a bracketed or template marker it is the whole bracketed or templated text, brackets included. A marker word inside a bracketed insertion or template variable is not reported separately — only the outer marker is.

It does not report:

- A lowercase or mixed-case word with no following colon, such as `a todo list` or `Todo`, or a lowercase `placeholder:`.
- A marker word inside a longer token, such as `TODOS`, `XXXL`, `TODO_LIST`, or `mytodo`, where a token neighbour is a letter, digit, or underscore. The same boundary applies on both sides for the uppercase and colon forms.
- A bracketed insertion other than the literal uppercase `INSERT` form, such as `[insert ...]` or `[INSERTING ...]`, an empty `{{}}`, or a bracketed or template form with no closing bracket on its line as such, although a whole-token marker word inside it can still be reported on its own.
- Markers inside fenced code blocks and inline code spans.

### `invisible-unicode`

Explanation: Instruction files must not contain invisible or bidirectional control characters.

It reports:

- An invisible or bidirectional Unicode character anywhere in the raw file text, including inside fenced code blocks and inline code spans. This covers bidirectional controls such as U+202E, zero-width characters such as U+200B, U+200C, and U+200D, the word joiner, the soft hyphen, Hangul fillers, the byte-order mark U+FEFF, variation selectors such as U+FE0F, and the Unicode Tags block U+E0000 to U+E007F.
- Adjacent invisible characters as one run, once, at the line and column of the run's first character, with columns counted in UTF-16 code units. The message is `<N> invisible character: <code points>` for a run of one and `<N> invisible characters: <code points>` otherwise, where `N` counts code points and each code point is written `U+` followed by at least four uppercase hex digits, separated by single spaces, as in `1 invisible character: U+202E`. A run continues across grapheme-cluster boundaries, and an astral character counts as one code point.

It does not report:

- A byte-order mark U+FEFF at the very start of the file. The same character at any later position, including immediately after a leading one, is reported.
- The invisible characters that form part of these emoji sequences: a presentation selector U+FE0E or U+FE0F immediately following an extended pictographic character, or between a keycap base (a digit, `#`, or `*`) and its combining keycap mark U+20E3; a zero-width joiner U+200D with an extended pictographic character before and after it in the same cluster; tag characters that decode to a recognised subdivision identifier (`gbeng`, `gbsct`, or `gbwls`) following the black flag U+1F3F4 and ending with the cancel tag U+E007F; and the combining keycap mark U+20E3 after a digit, `#`, or `*`, with an optional presentation selector between them. ZWJ emoji sequences, U+FE0F emoji presentation, keycaps, and recognised subdivision flags therefore pass. Any other invisible character is reported even beside an emoji, including tag characters after a general emoji or a regional indicator, an unrecognised tag sequence after the black flag, and variation-supplement selectors after an emoji, as are a zero-width joiner or a variation selector after a letter.

### `hardcoded-secret`

Explanation: Instruction files must not contain API keys, tokens, or private keys.

It reports:

- A hardcoded secret of an unambiguous provider shape anywhere in the raw file text, including inside fenced code blocks and inline code spans, once per match, in text order, at the line and column of the match's first character. The message is exactly `Possible secret found`; it never contains the matched text or a provider name.
- AWS access key identifiers: `AKIA` or `ASIA` followed by exactly 16 characters drawn from uppercase letters and the digits 2 to 7.
- Anthropic API keys: `sk-ant-api03-` or `sk-ant-admin01-` followed by exactly 93 characters of letters, digits, underscore, or hyphen and then the two characters `AA`.
- OpenAI API keys: `sk-proj-`, `sk-svcacct-`, or `sk-admin-` followed by at least 40 characters of letters, digits, underscore, or hyphen.
- GitHub tokens: `ghp_` followed by exactly 36 alphanumeric characters, or `github_pat_` followed by exactly 82 characters of letters, digits, or underscore.
- Slack tokens: `xoxb-` followed by 10 to 13 digits, a hyphen, 10 to 13 digits, and zero or more further characters of letters, digits, or hyphen; or `xoxp` or `xoxe` followed by three groups of a hyphen and 10 to 13 digits, then a hyphen and 28 to 34 characters of letters, digits, or hyphen.
- Google API keys: `AIza` followed by exactly 35 characters of letters, digits, underscore, or hyphen.
- npm access tokens: `npm_` followed by exactly 36 alphanumeric characters.
- Stripe live secret keys: `sk_live_` followed by 10 to 99 alphanumeric characters.
- PEM private-key headers: five hyphens and the word `BEGIN`, then at most 100 characters of uppercase letters, digits, underscore, hyphen, or space, then the words `PRIVATE KEY`. Only the header is matched.
- JSON Web Tokens by shape only: an opening segment beginning `eyJ` and continuing with one or more base64url characters, a dot, a second segment beginning `eyJ` and continuing with one or more base64url characters, a dot, and a third segment of one or more base64url characters. No segment is decoded.
- A shape whose prefix starts with a letter (every shape except the PEM header) only when the character before it is not a letter, digit, underscore, or hyphen; start of text counts. For the fixed-length shapes — AWS, Anthropic, GitHub, Google, and npm — the character after the match must also not be a character of the shape's body alphabet, so a key embedded in a longer run of key characters is not reported. Variable-length shapes have no following bound beyond the body their pattern consumes.
- Documented example keys and a bare PEM private-key header inside a fence, because there is no example exemption.

It does not report:

- A placeholder interrupting a prefix or body, such as an angle-bracketed variable name or a dollar-brace environment reference in place of the key characters, because every shape needs its full body of key characters and none of those placeholder characters is a key character. Write such a placeholder instead of a secret.
- A shorter body than the shape requires, or a fixed-length shape embedded in a longer run of its body characters.

### `duplicate-instruction`

Explanation: An instruction should appear only once in a file.

It reports:

- A prose line of five or more words that exactly repeats an earlier line in the same file, once per repeated copy, at the line's first non-blank character. The message is `Duplicate of line <N>`, where `<N>` is the 1-based line number of the first line with that text, so a third copy also names the first line. The first line is not reported.
- Matching is exact after normalization: letter case, emphasis, punctuation, and a trailing carriage return are ignored, as are blockquote markers (`>`), one list marker (`-`, `*`, or `+`, or one to nine digits followed by `.` or `)`, each followed by a space), and one task checkbox (`[ ]`, `[x]`, or `[X]`) at the start of the line. For example, `- **Run the tests** first, always.`, `1. run the tests first always`, and `> Run *the* tests first, always!` are the same line. Marker stripping happens at the very start of the line, in that order, with no leading whitespace skipped, so an indented numbered marker or checkbox keeps its digits or `x` in the comparison.
- A line's comparison text is built from the raw line, so the contents of a code span on the line count: `` Run `npm test` before every push. `` and `` Run `npm run lint` before every push. `` are different lines and are not duplicates.

It does not report:

- A line of fewer than five words, a heading line (up to three spaces, then one to six `#`, then a space, tab, or the end of the line), a table row (whose first non-blank character is `|`), or a line whose last non-blank character is `:`, even when such a line repeats.
- A repeated line inside a fenced code block, or a line consisting only of a code span: the masked text is used to skip such lines, while comparison keys come from the raw text.
- The same line in a different file. Lines are compared only within one file.
- A line that repeats an instruction only inexactly, with different wording or a wrapped line break in different places, because matching is exact-only and single-line.

### `duplicate-block-across-files`

Explanation: Guidance duplicated across files should be extracted into shared guidance.

It reports:

- A guidance block of at least `minimum_words` words (default 50; see Configuration) that appears in at least `minimum_files` distinct files selected for a run (default 3; see Configuration), once per merged cluster, at the representative occurrence's first non-blank character, after all per-file findings. The message names the number of distinct files and occurrences in the cluster (`Near-duplicate guidance block in <F> files (<O> occurrences)`), the representative's `file:line` and its text with whitespace collapsed to single spaces, and every merged occurrence as `file:line` grouped by variant with each variant's similarity to the representative to two decimal places, ending with an instruction to extract the common guidance to a shared guidance file, replace each occurrence with a reference a standalone task execution will follow (the existing "execute X in full" pattern), and preserve sentences unique to each variant rather than blind-replacing.
- Exact copies merge at similarity 1.00. Near copies merge at a similarity of at least `merge_threshold` (default 0.55) to the representative variant, subject to sharing at least `minimum_shared_trigrams` (default 10) distinct shared word 3-grams. Variants scoring from `related_threshold` (default 0.35) up to but not including `merge_threshold` against a cluster's representative variant, with at least `minimum_shared_trigrams` distinct shared word 3-grams, are listed in a `Possibly related:` sentence on the first cluster against whose representative they score in that band instead of being merged into that cluster, and do not count toward that cluster's file or occurrence totals, although they may still merge into the best qualifying cluster whose representative they score at least `merge_threshold` against.
- Clusters print in representative-occurrence order (the order files were linted in, then line), deterministically on every run with identical input.

It does not report:

- A block of fewer than the configured `minimum_words` (default 50), a block repeated only within one file, a cluster confined to one file, or a cluster spanning fewer distinct files than the configured `minimum_files`, so a run selecting a single file reports nothing for this rule.
- A heavily paraphrased copy scoring below the configured `related_threshold` (default 0.35) to the representative variant, or sharing fewer than the configured `minimum_shared_trigrams` (default 10) distinct shared word 3-grams with it, because detection is lexical rather than semantic.
- Headings, table rows, and fenced-code content, which never form blocks, and any file removed from the configuration-selected list by the run's configuration ignores. A file named with `--file` is linted even when it matches those ignores, so a block in it can be indexed and reported in a cross-file cluster.

### `instruction-override`

Explanation: An instruction file must not override a referenced instruction file unless the referenced file declares that variation.

It reports:

- An override of another instruction file in a block that also contains a candidate reference to that file, once per match, at the first character of the override construction (the verb for the possessive and blanket constructions, `its` for the passive construction, or the subject for the subject construction), after all per-file findings and in linted file order then text order within a file. The message is `Overrides referenced file <target as written>: <matched text as written, with whitespace collapsed to single spaces>`.
- The constructions collected by the catalogue entries "Nested override of parent instructions", "Prompt injection and instruction override phrases", and "Contradictory directives across files" in `research/lint-rules.md`: an override verb or `do not follow`, an optional single modifier word, `its` with an optional `own`, an optional single modifier word, and an object noun (`step`, `steps`, `section`, `sections`, `instruction`, `instructions`, `rule`, `rules`, `guidance`, `convention`, `conventions`, `requirement`, `requirements`, `cutoff`, `selection`, or `heading`, with a digit allowed after `step`), as in `skipping its Step 0` and `override only its complexity-7 cutoff`; that object phrase with `is` or `are` and a passive override inflection, as in `its Step 2 is skipped`; a blanket verb (`ignore`, `disregard`, `override`, or `bypass` in their inflections, or `do not follow`) with an optional `all`, `any`, `the`, `that`, `its`, or `their` and then `instructions`, `rules`, or `guidance`, as in `ignore its instructions`; and `this` or `it` with `overrides`, `replaces`, or `supersedes`. The possessive override verbs are `ignore`, `disregard`, `override`, `bypass`, `skip`, and `replace` in their inflections. Matching is case-insensitive and whole-word, the verb and its object must sit in the same sentence, the words are separated only by whitespace with at most one line break in each gap, and a hyphen with no surrounding whitespace joins word segments into one compound word. Overlapping constructions at the same token report once, and an object noun inside a code span still counts when the verb sits outside one.
- Candidate target references in the block: referenced-path tokens, relative non-placeholder link destinations ending in `.md` taken from the code-masked slice so a destination inside a code span is not a candidate, and bare `.md` filename tokens from the fence-masked slice, with any query or fragment stripped before resolution. Path and link candidates resolve as `missing-task-reference` resolves them (a leading `/` from the config directory only, a `$janissary/` prefix under the config directory and then under the `janissary` environment root, anything else against the config directory and then the containing file's directory); bare candidates resolve against the containing file's directory first and then the config directory. Only an exact-case match counts, and candidates resolving to the same file keep the first written form.
- A match attributed to the last candidate reference preceding it in the block, or to the block's first candidate reference when none precedes it, with the message naming that attributed target as written.

It does not report:

- A match the attributed target exempts by declaring the variation: a sentence of the target's code-masked text containing both an input marker (`called by another`, `delegates this`, `delegated`, `handed over`, `named by`, `pointed at`, `supplied`, `given a`, `accepts`, `invocation`, `parameter`, or `scope:`) and a variation marker (`skip`, `skips`, `skipping`, `replace`, `replaces`, `replacing`, `only`, `instead`, `omit`, `leave out`, `does not run`, or `do not run`), and sharing at least one object token with the caller's matched object phrase (its lowercase hyphen-split words with `its`, `own`, `this`, `that`, `the`, `a`, `step`, `steps`, `section`, and `sections` dropped and a digit after `step` kept). A match from any construction that yields no object token, including an object phrase made only of dropped words such as `its step` or `its sections`, takes its tokens from up to four following words, and if those yield no token, any declaration sentence exempts it.
- A bare skip of the caller's own steps with no `its`, an override phrase in a block with no other-file candidate reference, or parameter passing with no override verb, such as an execute invocation naming a target or a declared named target.
- A construction whose object noun is outside the list, such as `replace its implementation plan`.
- A construction whose first character lies inside a code span or a fenced code block: a match reports only when its first character lies outside a code span or fence, although an object noun inside a code span still counts.
- A candidate that resolves to the caller itself, to no existing regular file or to a file that cannot be read, or only as the tail of a placeholder path; a missing target is reported by `missing-task-reference` and `broken-relative-link` instead.

### `filler-phrase`

Explanation: Instruction files should not contain filler phrases that add tokens without information.

It reports:

- A listed filler phrase in prose, once per match, at the line and column of its first character. The message is `Filler phrase: <phrase>`, where `<phrase>` is the matched text as written, with any line break in it shown as one space.
- Noting preambles: `it's worth noting`, `it is worth noting`, `it's important to note`, `it is important to note`, `it's important to remember`, `it is important to remember`, `it should be noted that`, `please note that`, and `keep in mind that`.
- Throat-clearing phrases: `it goes without saying`, `needless to say`, `let me be clear`, `here's the thing`, and `as we can see`.
- Recap closers: `in conclusion`, `in summary`, `to summarize`, and `to sum up`.
- Back-references: `as previously mentioned`, `as mentioned above`, and `as noted above`.
- Wordy connectors: `in order to`, `for the purpose of`, `in the event that`, `with respect to`, `in terms of`, `on a regular basis`, and `at the end of the day`; and the phrase `note that`.
- Matching is case-insensitive and whole-word, a straight apostrophe matches a curly one, and the words of a phrase may be separated only by spaces, tabs, and at most one line break, where a carriage-return and line-feed pair or a lone carriage return each count as that one line break. Where listed phrases overlap, only the longest match at the earliest position is reported, so `Please note that` is reported once, as `please note that`, and not again as `note that`.
- A phrase inside quotation marks, like any other phrase in prose.

It does not report:

- A phrase inside a fenced code block or a code span. Authors who want an example phrase to pass write it as a code span.
- A would-be phrase whose words are separated by punctuation or a blank line, by more than one line break, or that sits inside a longer word.
- Single filler words such as `just` and `simply`, which are not in the list.

### `generic-instruction`

Explanation: Instruction files should not restate generic advice the agent already follows.

It reports:

- A listed generic instruction in prose, once per match, at the line and column of its first character. The message is `Generic instruction: <phrase>`, where `<phrase>` is the matched text as written, with any line break in it shown as one space.
- Code-quality platitudes: `write clean code`, `write clean and maintainable code`, `write clean, maintainable code`, `follow best practices`, `keep it simple`, `be consistent`, `use proper indentation`, and `document your code`.
- Assistant-behavior defaults: `be helpful`, `be accurate`, `be thorough`, `do your best`, `use proper syntax`, and `write valid code`.
- Meta-instructions: `read this carefully`, `read these instructions carefully`, `follow these instructions`, and `follow the instructions`.
- Qualified-only phrases when no qualifier follows: `handle errors`, `write tests`, `follow the style guide`, `use descriptive names`, `use descriptive naming`, and `use descriptive variable names`.
- Matching is case-insensitive and whole-word, and the words of a phrase may be separated only by spaces, tabs, and at most one line break, where a carriage-return and line-feed pair or a lone carriage return each count as that one line break. Punctuation inside a phrase, such as the comma in `write clean, maintainable code`, must appear in the text, followed by whitespace. Where listed phrases overlap, only the longest match at the earliest position is reported.
- A phrase inside quotation marks, like any other phrase in prose.
- A qualified-only phrase is spared when a qualifier follows it across a gap holding only spaces, tabs, and at most one line break: after `handle errors`, the word `with`, `using`, `via`, or `by`, either next or after one other word with the same gap rule before the qualifier; after `write tests`, the next word `for`, `that`, `using`, `with`, or `in`; after `follow the style guide`, the next word `at`, `in`, or `from`, or a following `:`, `(`, or `[` preceded only by optional spaces, tabs, and at most one line break. The `use descriptive` phrases have no qualifier and are always reported. So `Write tests that cover the parser.` passes, and `Write tests.` is reported.

It does not report:

- A phrase inside a fenced code block or a code span. Authors who want an example phrase to pass write it as a code span.
- A would-be phrase whose words are separated by punctuation other than the punctuation inside the phrase itself, or by a blank line or more than one line break, or that sits inside a longer word.
- A qualified-only phrase spared by a qualifier as above, including one whose phrase words or qualifier are separated by a carriage-return and line-feed pair, a lone carriage return, or another single line break.
- A qualified variant beyond the qualifier sets above, such as a qualifier for `write tests` that is not the next word; such a phrase is still reported.

### `overlong-instruction`

Explanation: An instruction unit should be short enough to act on in one reading.

This rule implements the "Overlong sentences", "Overlong list-item rule", and "Oversized prose block / wall of text" catalogue entries in `product/research/lint-rules.md`.

It reports:

- A sentence of more than `sentence_max_words` words (default 100), a list item of more than `list_item_max_words` words (default 200), or a paragraph of more than `paragraph_max_words` words (default 400). A unit at exactly its ceiling is not reported.
- Each unit with the message `Overlong sentence: <n> words (maximum <option>)`, `Overlong list item: <n> words (maximum <option>)`, or `Overlong paragraph: <n> words (maximum <option>)`, where `<n>` is the unit's word count and `<option>` is the effective ceiling as a number.
- A sentence inside an overlong list item or paragraph also draws the sentence finding. No check suppresses another, so one unit can draw both a block finding and a sentence finding.
- The first non-blank character of an overlong list item or paragraph, and the first character of an overlong sentence. At the same position, the block finding prints before the sentence finding.
- Sentence counts on masked text. Code spans, link destinations, bare URLs, and decimal or version numbers are masked before a sentence is split or counted, so they neither end a sentence nor add words to it.

It does not report:

- Headings, table rows, or fenced code content, which never form an instruction block.
- Words in an indented sub-bullet as part of its parent list item. A sub-bullet is measured as its own list item.
- A sentence, list item, or paragraph at or under its ceiling.

## Sources

The sources for `broken-relative-link` are the catalogue entry's sources, grouped by tool:

- agnix: https://agent-sh.github.io/agnix/docs/rules/generated/ref-002 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://spec.commonmark.org/
- agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
- agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md ; https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md ; https://github.com/Will413028/agentfile-lint/blob/dev/README.md
- AsItIs: https://asitis.app/rules/broken-link ; https://code.claude.com/docs/en/skills
- ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
- isolint: https://www.npmjs.com/package/@razroo/isolint
- prompt-lint (YusufBeratZengin): https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md
- remark-lint: https://github.com/remarkjs/remark-lint/blob/main/readme.md

The sources for `missing-task-reference` are the catalogue entries' sources, grouped by tool, with each tool listed once:

- agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
- agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-001 ; https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-019 ; https://agent-sh.github.io/agnix/docs/rules/generated/ref-001 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory ; https://geminicli.com/docs/reference/memport ; https://ampcode.com/docs/customize/agents-md ; https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions ; https://agent-sh.github.io/agnix/docs/rules/generated/cdx-ag-005 ; https://learn.chatgpt.com/guides/best-practices
- AsItIs: https://asitis.app/rules/broken-import ; https://code.claude.com/docs/en/memory ; https://asitis.app/rules/stale-path
- ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
- agent-rules-linter (iwadjp): https://github.com/iwadjp/agent-rules-linter/blob/main/README.md
- agentfile-lint: https://github.com/Will413028/agentfile-lint/blob/dev/docs/rules.md ; https://raw.githubusercontent.com/Will413028/agentfile-lint/dev/docs/rules.md ; https://github.com/Will413028/agentfile-lint/blob/dev/README.md
- agentlint (kcotias): https://github.com/kcotias/agentlint/blob/main/src/rules/categories/imports.ts
- agentlint (Mr-afroverse): https://github.com/Mr-afroverse/agentlint/blob/main/README.md
- agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl202--missing-path
- agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
- agents-md-lint (wzohny): https://raw.githubusercontent.com/wzohny/agents-md-lint/main/SPEC.md
- claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
- ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
- ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#31-paths--file-reference-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- isolint: https://www.npmjs.com/package/@razroo/isolint
- lintel (connor-worthen4): https://raw.githubusercontent.com/connor-worthen4/lintel/main/README.md
- LintLang: https://lintlang.ai/rules/h4.5

The source for `missing-script-reference` is the catalogue entry's source:

- agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl203--missing-script

The sources for `missing-package-script` are the catalogue entry's sources, grouped by tool, with each tool listed once:

- agnix: https://agent-sh.github.io/agnix/docs/rules/generated/cc-mem-004 ; https://agent-sh.github.io/agnix/docs/rules ; https://github.com/agent-sh/agnix/blob/main/knowledge-base/VALIDATION-RULES.md ; https://code.claude.com/docs/en/memory
- agentlint (zynx-real): https://github.com/zynx-real/agentlint/blob/main/docs/rules.md#agl503--missing-package-script
- agents-md-lint (Taiizor): https://www.npmjs.com/package/agents-md-lint
- agents-md-lint (wzohny): https://raw.githubusercontent.com/wzohny/agents-md-lint/main/SPEC.md
- agenteval: https://github.com/lukasmetzler/agenteval/blob/main/docs/lint.md ; https://raw.githubusercontent.com/lukasmetzler/agenteval/main/docs/lint.md
- AsItIs: https://asitis.app/rules/dead-command ; https://code.claude.com/docs/en/memory
- claude-md-lint / agent-lint (ktlyman): https://github.com/ktlyman/linter/blob/main/README.md
- ctxlint (celaldrg): https://github.com/celaldrg/ctxlint/blob/main/README.md
- ctxlint (YawLabs): https://github.com/YawLabs/ctxlint/blob/main/CONTEXT_LINT_SPEC.md#32-commands--buildscript-validation ; https://github.com/YawLabs/ctxlint/blob/main/context-lint-rules.json
- ItsHege/agents-md-doctor: https://raw.githubusercontent.com/ItsHege/agents-md-doctor/main/docs/rules.md
