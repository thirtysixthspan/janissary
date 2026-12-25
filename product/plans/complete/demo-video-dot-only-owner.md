# Reject a demo repository owner made only of dots

**Complexity: 2/10** — 4 added production lines in 1 production file, 3 requirements and 3 scenarios (p=3.71)

## Goal

A demos repository owner made only of dots must not be accepted as the demo repository. Today a setting such as `./evil` or `../evil`, or a scp-like project origin such as `git@github.com:../evil.git`, is accepted and the canonical URL built from it collapses under URL normalization to a different single-segment repository, so a pull silently targets a repository other than the one named. Rejecting a dot-only owner at repository resolution makes such a setting count as absent and such an origin give no default, exactly as other malformed values already do.

## Requirements

1. A repository setting whose owner is made only of dots (`.`, `..` or `...`) is not resolved as the demo repository: it counts as absent, so a valid project origin derives the default as it does for a malformed setting, and with no usable origin the pull stops with the pinned no-default message instead of building a canonical URL from the dot-only owner. (Backlog entry: "A demos repository owner made only of dots is accepted and resolves to a different GitHub repository in the canonical URL.")
2. A GitHub project origin whose owner is made only of dots gives no default and stops with the pinned no-default message, for every origin form the parser accepts, instead of deriving a repository such as `../evil-demos`.
3. An owner that contains dots among other characters, and every repository that is valid today, resolves exactly as before, so the character class of acceptable owners and repository names is otherwise unchanged.

## Design decisions

- Reject a dot-only owner in both places that accept an owner in `scripts/demo-video/repository.mjs`: the setting branch of `resolveRepository`, where a rejected setting falls through to origin derivation as a malformed setting already does, and the owner check returned by `parseGitHubRepository`, where a rejected origin yields no default. This links requirements 1 and 2 to the two sources the backlog entry names, and because `classifyExisting` compares an existing clone through the same parser, a dot-only origin on an existing clone becomes foreign instead of matching a dot-only resolved repository.
- Test for "made only of dots" as a part consisting entirely of one or more dots, on top of the existing character class, rather than rejecting only `.` and `..` or any owner containing a dot. This links requirement 3 to the title's boundary: `.` and `..` are the segments URL normalization collapses, `...` is the same dot-only owner in a form normalization leaves standing, and an owner such as `a.b` or `.a` has other characters and keeps resolving. A dot-only repository name is not rejected: the entry is about the owner, and the `.git` suffix in the canonical URL means a dot-only name segment never stands alone as a dot segment.
- Keep the HTTPS and `ssh://` path through the URL parser unchanged: normalization there already removes `.` and `..` segments before segmentation, and the new owner check in the shared return also rejects `...` and any dot-only owner the parser leaves standing, for those forms and the scp-like form alike. This links requirement 2 to every accepted origin form with one owner rule.
- Add the cases to the repository-resolution cluster in `scripts/demo-video/repository.test.mjs` beside the malformed-setting and pinned-message cases, looping the dot-only owners through the existing `resolveRepository` seam and its fake origin runner. This links requirements 1 and 2 to the observable resolved repository or exact refusal message, with no clone attempted.
- Record the behaviour in `product/specs/demo-videos.md`, because the pull resolution it describes gains a refusal the spec does not state; the application-config spec's character rule for reading the setting is unchanged, since the setting is counted absent at pull resolution rather than at config reading.

## Preserved behavior

1. A valid set repository still wins over an absent or off-GitHub origin; the representative existing test is 'lets the set repository win over an absent origin' in `scripts/demo-video/repository.test.mjs`, and it guards against the new owner check rejecting a setting that must still win.
2. A malformed setting still counts as absent and derives from origin; the representative existing test is 'treats a malformed setting as absent and derives from origin' in `scripts/demo-video/repository.test.mjs`, and it guards against a dot-only setting gaining its own error path instead of the absent treatment.
3. The default still derives from HTTPS, scp-like and `ssh://` origins with `.git` stripped; the representative existing tests are 'derives the default from an HTTPS origin with .git stripped', 'derives the default from a scp-like SSH origin' and 'derives the default from an ssh:// origin' in `scripts/demo-video/repository.test.mjs`, and they guard against the owner check narrowing names or owners that must still derive.
4. An absent, non-GitHub-host or extra-segment origin still stops with the pinned no-default message; the representative existing tests are 'stops with the pinned message when origin is absent', 'stops with the pinned message for a non-GitHub host' and 'stops with the pinned message for extra origin path segments' in `scripts/demo-video/repository.test.mjs`, and they guard against a dot-only origin stopping with any other message.

## Assumptions

1. `scripts/demo-video/repository.mjs:5` settles the current owner and name character class in `"const PART = /^[A-Za-z0-9._-]+$/;"`, which admits a part made only of dots.
2. `scripts/demo-video/repository.mjs:6` settles that the setting is accepted under the same character class in `"const REPOSITORY = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;"`.
3. `scripts/demo-video/repository.mjs:54` settles that an accepted setting becomes the canonical URL by string interpolation in `"url: \`https://github.com/${owner}/${name}.git\`"`, where a `.` or `..` owner is left for URL normalization to collapse.
4. `scripts/demo-video/repository.mjs:38` settles that HTTPS and `ssh://` origins are segmented after URL parsing, while `scripts/demo-video/repository.mjs:42` settles that a scp-like origin is segmented by splitting the text after the host colon, so only the scp-like form leaves a `..` owner standing.
5. `scripts/demo-video/repository.mjs:47` settles that `parseGitHubRepository` accepts an owner and name when both match the character class, in `"return PART.test(owner) && PART.test(name) ? { owner, name } : null;"`.

## Existing functionality

1. `scripts/demo-video/repository.mjs:50` `resolveRepository` lets a valid setting win and treats a malformed one as absent by falling through to origin derivation; reuse that fall-through for a dot-only owner.
2. `scripts/demo-video/repository.mjs:23` `parseGitHubRepository` is the single parser for HTTPS, `ssh://` and scp-like origins, and `scripts/demo-video/repository.mjs:221` `classifyExisting` reuses it for an existing clone's origin; tighten its owner acceptance once and reuse it in both places.
3. `scripts/demo-video/repository.test.mjs:159` 'treats a malformed setting as absent and derives from origin' and `scripts/demo-video/repository.test.mjs:189` 'stops with the pinned message when origin is absent' pin the two outcomes a dot-only owner must join; add the new cases beside them through `fakeOriginRunner`.
4. `product/specs/demo-videos.md:1` is the demo-videos spec and states checking behaviour only; add the pull-resolution behaviour beside it.

## Implementation steps

1. In `scripts/demo-video/repository.mjs`, add a dot-only test for a part and apply it to the owner only: in `resolveRepository` a setting whose owner is dot-only falls through to origin derivation instead of returning, and in `parseGitHubRepository` a dot-only owner makes the parse return no repository. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/repository.test.mjs`, add the resolution cases named in the Tests section beside the malformed-setting case. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add a short pull-resolution passage stating that a dot-only owner in the setting counts as no setting and a dot-only owner in the origin gives no default, while an owner containing dots among other characters is accepted. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'treats a dot-only owner setting as absent and derives from origin' — for each owner `.`, `..` and `...` in `<owner>/evil`, with a valid scp-like origin, the resolved repository is the derived `downowner/down-project-demos` with its canonical URL, never the setting (requirement 1); accepting any of the three owners, including a fix that rejects only `.` and `..`, fails an exact resolved-repository assertion.
- `scripts/demo-video/repository.test.mjs`: 'stops with the pinned message for an origin with a dot-only owner' — for scp-like origins with each dot-only owner and an HTTPS origin with a `...` owner, resolution throws exactly the no-default message (requirement 2); deriving `../evil-demos` or any other repository from a dot-only owner fails the exact message assertion.
- `scripts/demo-video/repository.test.mjs`: 'accepts an owner containing dots but not made only of dots' — settings whose owners contain dots among other characters resolve to exactly those repositories and canonical URLs (requirement 3); rejecting any owner that contains a dot fails these assertions.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Rejecting a dot-only repository name, rejecting owners or names on any other GitHub rule such as hyphen edges, and changing the config decoder's character class in `src/config-decode.ts`: the entry is the dot-only owner at pull resolution, and a dot-only-owner setting counted absent there needs no config change.
- Percent-encoded owners and any other characters outside the existing class, which the current character class already rejects.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily remove the dot-only owner rejection from both `resolveRepository` and `parseGitHubRepository`, run `npm --silent run check:diff -- --quiet`, and confirm the new dot-only setting and origin cases fail because a repository is resolved from the dot-only owner instead of deriving or stopping; restore the rejection and confirm the check is green again. The change is incomplete if a dot-only owner still resolves to a canonical URL, or if an owner containing dots among other characters stops resolving.
