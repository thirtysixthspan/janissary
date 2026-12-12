# docs(agent-lint): document the config-directory containment limit for link destinations

**Complexity: 2/10** — documentation only, 0 production lines or files, 5 requirements, 5 scenarios (p=3.50); the handoff waived any complexity-7 stop, and the computed rating is below it in any case.

## Goal

The Rules section of `agent-lint/README.md` implies a destination is reported only when it names no existing file or directory and that an existing directory is valid, but a destination whose resolved path escapes the config file's directory is always reported with the plain not-found message without any existence or case check, even when something exists there. Document that containment limit in the "It reports" list for `broken-relative-link` so a stand-alone config placed below the files it links to does not send the reader hunting for files the message wrongly says are absent.

## Requirements

1. The "It reports" list in the `broken-relative-link` section of `agent-lint/README.md` gains a bullet stating, in resolved-path terms, that a destination whose resolved path lies outside the config file's directory is reported with the plain `Link target not found: <target>` message even when a file or directory exists there.
2. The bullet states the criterion is the resolved path, not the spelling of the destination: a `../` destination that re-enters the config file's directory is checked normally, and one that stays outside is not.
3. The bullet states that an outside destination receives no case-differing hint, matching the plain message it is reported with.
4. No behavior changes: `agent-lint/src/rules/broken-relative-link.ts` and `agent-lint/src/fs/exact-path.ts` are untouched, so the containment short-circuit and the plain message keep passing exactly as their existing tests pin them.
5. `product/specs/agent-lint.md` already states this behavior in its checked-paths-outside and broken-relative-links sections, so the new README wording is consistent with the spec and no spec edit is needed unless that reading finds a contradiction.

## Design decisions

- Add one bullet to the "It reports" list in `agent-lint/README.md`, as the last bullet after the existing-directory bullet it qualifies, rather than rewriting the missing, case, or directory bullets.
- Phrase the limit with "resolved path" and "config file's directory", the terms the surrounding README bullets already use for how destinations resolve, so the bullet reads as a limit on resolution rather than as a ban on `../` spellings.
- State "even when a file or directory exists there" and "no case-differing hint" explicitly, because those are the two surprises the plain message otherwise hides.
- Do not change `agent-lint/src/rules/broken-relative-link.ts` or `agent-lint/src/fs/exact-path.ts`: the containment behavior itself remains by design, and only the documentation of the surprise is removed.
- Leave `product/specs/agent-lint.md` unchanged: its "Checked paths outside the directory being checked" section already says a path resolving outside is treated as missing even when a file exists beside that directory, is never given a case hint, and that the directory itself is not outside it.

## Preserved behavior

1. A destination escaping the config directory is reported with the plain message and no case hint. Pinned by "reports a destination escaping the config directory with the plain message and no case hint" in `agent-lint/src/rules/broken-relative-link.test.ts`.
2. An existing sibling file outside the config directory is still reported missing by `checkExactPath`. Pinned by "reports missing for an existing sibling file reached only by a parent segment" in `agent-lint/src/fs/exact-path.test.ts`.
3. A `../` destination that resolves back inside the config directory is checked normally, including a case-differing hint. Pinned by "reports both case-differing segments from a subdirectory file" in `agent-lint/src/rules/broken-relative-link.test.ts`.
4. The config directory itself is found, not treated as outside. Pinned by "finds the config directory itself" in `agent-lint/src/fs/exact-path.test.ts`.
5. An existing destination inside the config directory, including a directory with or without a trailing slash, is still valid. Pinned by "passes an existing file and an existing directory with and without a trailing slash" in `agent-lint/src/rules/broken-relative-link.test.ts`.

## Assumptions

1. `agent-lint/src/rules/broken-relative-link.ts:151` "`const relative = relativeSegments(file.configDir, resolved.segments);`" computes the resolved segments against the config directory before any existence check.
2. `agent-lint/src/rules/broken-relative-link.ts:152` "`if (relative === null) {`" reports the plain message and returns, so an outside destination never reaches `checkExactPath` or the case-hint branch.
3. `agent-lint/src/fs/exact-path.ts:20` "`if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {`" returns missing for a path outside the config directory even when called directly.
4. `agent-lint/README.md:114` "`A destination that exists as a directory, with or without a trailing slash, is valid and is not reported.`" is the last "It reports" bullet and the claim the new bullet qualifies.
5. `product/specs/agent-lint.md:21` "`A checked path that resolves outside the directory being checked is treated as missing, even when a file with that name exists beside that directory, and it is never given a case hint for a file outside that directory.`" already settles the behavior the README bullet describes.

## Existing functionality

1. `agent-lint/src/rules/broken-relative-link.ts:101` "`function relativeSegments(configDir: string, segments: string[]): string[] | null {`" is the containment test the bullet describes in resolved-path terms; reused unchanged.
2. `agent-lint/src/rules/broken-relative-link.ts:149` "`const plain = `Link target not found: ${raw}`;`" is the plain message the bullet names, with the destination exactly as written; reused unchanged.
3. `agent-lint/README.md:108` "`An inline link, image, or `[label]: destination` reference definition whose relative destination names no existing file or directory.`" through line 114 already define when destinations are reported and when a directory is valid; the new bullet extends that list rather than restating it.
4. `product/specs/agent-lint.md:29` "`A path that resolves outside the directory being checked is reported as missing without a case hint, as described above.`" already covers the limit in the spec; reused as the consistency check for the README wording.

## Implementation steps

1. Add the containment bullet to the "It reports" list in the `broken-relative-link` section of `agent-lint/README.md` per requirements 1 to 3, stating the plain message, the even-when-it-exists case, the absence of a case-differing hint, and the re-entering `../` case. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.
2. Confirm `agent-lint/src/rules/broken-relative-link.ts`, `agent-lint/src/fs/exact-path.ts`, and `product/specs/agent-lint.md` are unchanged, and read the new bullet beside the spec sections named in requirement 5 for consistency. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.

## UI design

1. **README rule list.** The "It reports" list under `broken-relative-link` in `agent-lint/README.md` gains one final bullet qualifying the preceding missing-destination and existing-directory bullets. The section keeps its place under Rules, and no new heading, command example, or interactive state is introduced.

## Tests

Documentation-only change: no automated tests are added, because `agent-lint/src/rules/broken-relative-link.ts` and `agent-lint/src/fs/exact-path.ts` do not change and their existing tests already pin the containment limit, the plain message, the absence of a case hint, and the re-entering `../` case named under Preserved behavior. Verify by reading the new bullet against those tests and following the Verification section; a bullet that says `../` destinations are always outside, that an outside destination is existence-checked, or that it can carry a case hint is the failure this reading catches.

## Out of scope

- Any change to `agent-lint/src/rules/broken-relative-link.ts`, `agent-lint/src/fs/exact-path.ts`, the containment short-circuit, or the plain not-found message.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page: no command, flag, or key binding changes, and `agent-lint/README.md` is the package README the resolved entry names.
- The other entry remaining in `product/backlog/pull-request.md`.
- The pull request title or description, which the resolved entry does not ask to correct.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication. Never run `npm run check`.
2. Read the new bullet beside `agent-lint/src/rules/broken-relative-link.ts:149` and `agent-lint/src/fs/exact-path.ts:20`: the resolved-path wording, the plain message even when a file or directory exists there, the absence of a case-differing hint, and the checked-normally re-entering `../` case match the code and the tests named under Preserved behavior. A bullet tied to the `../` spelling rather than the resolved path, or one omitting the even-when-it-exists case, shows the edit is incomplete.
3. `npm --prefix agent-lint run test` passes with the rule and exact-path sources untouched, including the escaping-destination, sibling-file, re-entering `../`, and config-directory-itself cases named under Preserved behavior.
