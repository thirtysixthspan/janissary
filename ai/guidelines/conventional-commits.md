# Conventional Commits 1.0.0

Follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) for every commit and PR title, including before the first release. A consistent history gives readers context and lets tools derive changelogs, version bumps, and build or release actions.

```text
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

- Start with a noun as the type. An optional scope is a parenthesized noun naming a section of the codebase. An optional `!` goes immediately before the required colon and space. Put a short description immediately after that separator. Leave one blank line before the optional free-form body and one before the footer block. The body may contain multiple paragraphs.
- Use `feat` for a new feature (SemVer minor) and `fix` for a bug fix (patch). Other types include `build`, `chore`, `ci`, `docs`, `style`, `refactor`, `perf`, `test`, and `revert`. They carry no implicit version bump. Keep type casing consistent.
- A breaking change is major with any type. Describe it using `!` in the prefix, an uppercase `BREAKING CHANGE: <description>` footer, or both. The footer token `BREAKING-CHANGE` is equivalent. When `!` stands alone, describe the break in the subject.
- Write other footers as a word token and a value separated by `:<space>` or `<space>#`. Use hyphens wherever a token would otherwise contain whitespace, as in `Reviewed-by`. The uppercase `BREAKING CHANGE` token is the space exception. A footer value may contain spaces and newlines and ends at the next valid footer token and separator.
- Implementations parse commit units case-insensitively except the uppercase breaking-change footer token.
- Prefer separate commits for distinct types when the workflow permits. Revert handling is tool-specific. For a revert, prefer `revert` with a `Refs:` footer naming the reverted commit SHAs.

```text
docs: correct spelling of CHANGELOG
```

```text
feat(config)!: replace the environment override

Use the project config to make the effective settings visible.

BREAKING CHANGE: the old environment variable is no longer read.
Refs: #123
```

The upstream FAQ covers type mistakes, squash workflows, and extending the convention. During an authorized edit to unreleased history, correct a wrong type with interactive rebase. Once released, follow the project's release tooling. Malformed subjects may be skipped by tools that read Conventional Commits. Use SemVer for extensions to the convention itself.
