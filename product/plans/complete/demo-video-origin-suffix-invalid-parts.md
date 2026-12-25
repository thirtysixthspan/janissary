# Pin origin derivation without a .git suffix and with invalid parts

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 3 requirements and 3 scenarios (p=3.07)

## Goal

A project whose GitHub origin has no `.git` suffix must still derive its demo repository by appending `-demos` to the intact repository name, and a GitHub origin whose owner or repository name holds a character outside the accepted set must give no default instead of deriving a malformed repository. Today `parseGitHubRepository` already behaves both ways, but no repository-resolution case discriminates either behavior: slicing the last four name characters unconditionally, or dropping the owner and name character check, passes every existing case. Adding the missing cases beside the existing derivation and pinned-refusal cases pins the boundary so a mangled name or a malformed derivation cannot ship silently.

## Requirements

1. A GitHub HTTPS origin without a `.git` suffix, `https://github.com/owner/project`, derives exactly owner `owner`, name `project-demos`, repository `owner/project-demos` and canonical URL `https://github.com/owner/project-demos.git` — the suffix is removed only when present, never by cutting the last four characters of an unsuffixed name. (Backlog entry: "No origin-derivation case uses a GitHub origin without a `.git` suffix or with an invalid character in the owner or repository name.")
2. A GitHub origin with a character outside letters, digits, dots, underscores and hyphens in the owner gives no default and stops with the pinned no-default message, in both the URL and scp-like origin forms, instead of deriving a repository from that owner.
3. A GitHub origin with a character outside letters, digits, dots, underscores and hyphens in the repository name gives no default and stops with the pinned no-default message, in both the URL and scp-like origin forms, instead of deriving a repository from that name.

## Design decisions

- Make no production change unless a new case fails against the current code: `parseGitHubRepository` in `scripts/demo-video/repository.mjs` already removes a trailing `.git` only when present and already accepts an origin only when both owner and stripped name match the accepted character class, so the gap named by the entry is missing coverage, not missing behavior. This links requirements 1–3 to the entry's evidence that the two plausible wrong implementations pass every case today.
- Pin the unsuffixed case through `resolveRepository` and the existing fake origin runner at `https://github.com/owner/project`, asserting the full resolved object exactly as the `.git`-stripped HTTPS case beside it does, so an unconditional four-character slice that turns `project` into `pro` fails the name, repository and URL assertions together.
- Use `+` as the invalid character, in the owner for requirement 2 and in the name for requirement 3, in one URL-form origin and one scp-like origin per case; `+` survives origin parsing into the owner and name segments, is outside the accepted class on both sides, and the two forms feed the shared acceptance check from both parsing branches, so dropping the check for the owner alone or for the name alone each fails its own case.
- Put the derivation case beside the existing HTTPS derivation cases and the invalid-character cases beside the existing pinned-message cases in `scripts/demo-video/repository.test.mjs`, reusing `fakeOriginRunner` and `withoutEnv` exactly as those neighboring cases do, so no new harness or fixture is needed.
- State the rule in `product/specs/demo-videos.md` under its pulling heading: an origin without a `.git` suffix derives from the intact name, and an owner or name holding a character outside the accepted set gives no default. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. An origin with `.git` still derives with the suffix stripped; the representative existing test is 'derives the default from an HTTPS origin with .git stripped' in `scripts/demo-video/repository.test.mjs`, and it guards against the unsuffixed case being pinned by removing `.git` handling instead of making it conditional.
2. The default still derives from scp-like and `ssh://` origins; the representative existing tests are 'derives the default from a scp-like SSH origin' and 'derives the default from an ssh:// origin' in `scripts/demo-video/repository.test.mjs`, and they guard against the shared parser's accepted forms narrowing while the new cases are added.
3. An absent origin, a non-GitHub host and extra path segments still stop with the pinned no-default message; the representative existing tests are 'stops with the pinned message when origin is absent', 'stops with the pinned message for a non-GitHub host' and 'stops with the pinned message for extra origin path segments' in `scripts/demo-video/repository.test.mjs`, and they guard against an invalid-character origin stopping with any other message or path.

## Assumptions

1. `scripts/demo-video/repository.mjs:47` settles that the suffix comes off only when present, in `"const name = rawName.endsWith('.git') ? rawName.slice(0, -4) : rawName;"`.
2. `scripts/demo-video/repository.mjs:5` settles the accepted character class for an owner or name part in `"const PART = /^[A-Za-z0-9._-]+$/;"`.
3. `scripts/demo-video/repository.mjs:48` settles that an origin is accepted only when both parts match that class, in `"return PART.test(owner) && !DOT_ONLY.test(owner) && PART.test(name) ? { owner, name } : null;"`.
4. `scripts/demo-video/repository.mjs:62` settles that a derived name is the parsed name with `-demos` appended, in `"const name = \`${parsed.name}-demos\`;"`, and `scripts/demo-video/repository.mjs:61` settles that an unparsed origin throws the pinned message, in `"if (parsed === null) throw new Error(NO_DEFAULT_MESSAGE);"`.

## Existing functionality

1. `scripts/demo-video/repository.mjs:24` `parseGitHubRepository` is the single parser for HTTPS, `ssh://` and scp-like origins, with the conditional `.git` strip at `:47` and the shared character acceptance at `:48`; pin that behavior in place instead of changing it.
2. `scripts/demo-video/repository.mjs:51` `resolveRepository` turns a parsed origin into `<name>-demos`, the repository string and the canonical HTTPS URL, and throws the pinned message when the origin does not parse; the new cases assert through this observable result.
3. `scripts/demo-video/repository.test.mjs:90` `fakeOriginRunner` supplies one origin string per case, and `scripts/demo-video/repository.test.mjs:194` 'derives the default from an HTTPS origin with .git stripped' is the exact-shape assertion the unsuffixed case mirrors.
4. `scripts/demo-video/repository.test.mjs:228` 'stops with the pinned message for extra origin path segments' pins the refusal shape the invalid-character cases join, next to the absent-origin and non-GitHub-host cases above it.
5. `product/specs/demo-videos.md:29` 'Pulling the demo repository' already states resolution from the setting and otherwise from the GitHub origin; add the suffix and invalid-character rule there.

## Implementation steps

1. In `scripts/demo-video/repository.test.mjs`, add the unsuffixed derivation case beside the existing HTTPS derivation cases and the invalid-owner and invalid-name cases beside the existing pinned-message cases, named in the Tests section. If any new case fails against the current parser, fix `parseGitHubRepository` in `scripts/demo-video/repository.mjs` minimally so the conditional suffix strip and the shared owner and name acceptance hold, and nothing else. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add to the pulling passage that a GitHub origin without a `.git` suffix derives the demo repository from the intact name, and that an owner or repository name with a character outside letters, digits, dots, underscores and hyphens gives no default. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'derives the default from an HTTPS origin without a .git suffix' — `https://github.com/owner/project` resolves to exactly `{ name: 'project-demos', owner: 'owner', repository: 'owner/project-demos', url: 'https://github.com/owner/project-demos.git' }` (requirement 1); slicing the last four name characters unconditionally resolves `pro-demos` and fails.
- `scripts/demo-video/repository.test.mjs`: 'stops with the pinned message for an origin with an invalid character in the owner' — `https://github.com/own+er/project.git` and `git@github.com:own+er/project.git` each throw exactly the no-default message (requirement 2); dropping the owner character check derives `own+er/project-demos` and fails.
- `scripts/demo-video/repository.test.mjs`: 'stops with the pinned message for an origin with an invalid character in the repository name' — `https://github.com/owner/pro+ject.git` and `git@github.com:owner/pro+ject.git` each throw exactly the no-default message (requirement 3); dropping the name character check derives `owner/pro+ject-demos` and fails.
- The preserved-behavior tests named above must keep passing unchanged, in particular the `.git`-stripped, scp-like and `ssh://` derivations and the absent, non-GitHub-host and extra-segment refusals.

## Out of scope

- Changing the accepted character class, the origin forms, the `-demos` derivation or the pinned messages: the current parser already states the promised behavior, and the entry names only the missing cases.
- Invalid characters that origin parsing already refuses before segmentation, such as spaces, backslashes, query or fragment parts, and percent-encoded spellings: those paths are not the class-check boundary this entry names.
- A dot-only repository name, owner or name rules beyond the existing class, and help pages or the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check for the suffix: temporarily make the name strip unconditional in `parseGitHubRepository`, run `npm --silent run check:diff -- --quiet`, and confirm exactly the new unsuffixed derivation case fails with a mangled `pro-demos` repository while the `.git` cases still pass; restore the conditional strip and confirm the check is green again.
3. Mutation check for the character class: temporarily drop the owner and name character acceptance in the parser's return, run `npm --silent run check:diff -- --quiet`, and confirm exactly the two new invalid-character cases fail because a repository is derived instead of stopping; restore the acceptance and confirm the check is green again. The change is incomplete if an unsuffixed origin derives a shortened name, or if an origin with `+` in its owner or name derives any repository.
