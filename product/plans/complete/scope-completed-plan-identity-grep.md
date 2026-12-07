# Scope the completed identity-alias grep to the source tree

**Complexity: 1/10** — no production code changes, 0 production files, 2 command corrections (p=2.35)

## Goal

The completed plan `product/plans/complete/remove-remote-child-identity.md` still instructs a verifier to run an unscoped `git grep -n RemoteChildIdentity` and expect no output. The plan file itself contains that name, so the command always reports the plan and the documented check can never pass. Scope both documented commands to the source tree so the verification measures what it meant to measure: the alias is gone from `src/`.

## Requirements

1. Requirement 3 of the completed plan runs `git grep -n RemoteChildIdentity -- src` instead of the unscoped command, so it finds no occurrence in the source tree.
2. The Verification paragraph runs `git grep -n RemoteChildIdentity -- src` instead of the unscoped command, so it prints nothing at the branch head.
3. Every other line of the completed plan is unchanged: its title, prose mentions of the alias, line references, design decisions, preserved behavior, assumptions, existing functionality, implementation steps, tests, and out-of-scope section.
4. The plan makes no claim that an unscoped grep is empty.

## Design decisions

- **Scope rather than reword.** The backlog's Proposal offers either scoping the commands or saying the only remaining match is the plan's own text. Scoping keeps a check that can actually fail when the alias returns to `src/`, while a reworded note would turn the check into prose. The plan's own subject is a type in `src/remote/frame/decode-child.ts`, so `src` is the tree the check is about.
- **Leave prose mentions alone.** The alias appears in the title and in explanatory text where it names the removed type, not as a command. Only the two executable grep commands are wrong, and the work item asks to leave the rest of the plan untouched.
- **No spec edit.** The product specs describe user-visible behavior; a completed plan's verification recipe is internal process text, not behavior, so no spec change would be truthful.

## Preserved behavior

None found. This repair changes only two command strings in a completed plan; it changes no application behavior.

## Assumptions

1. `product/plans/complete/remove-remote-child-identity.md:13` currently reads `` `git grep -n RemoteChildIdentity` finds no occurrence `` in Requirement 3.
2. `product/plans/complete/remove-remote-child-identity.md:52` currently reads `` `git grep -n RemoteChildIdentity` prints nothing `` in Verification.
3. `product/plans/complete/remove-remote-child-identity.md:7` says the alias lived in `src/remote/frame/decode-child.ts`, so `src` covers every file the original fix could have touched.

## Existing functionality

1. `product/plans/complete/remove-remote-child-identity.md:28` already uses a repository-wide grep as evidence, so a path-scoped grep is the same tool with an explicit pathspec rather than a new mechanism.
2. Git's `-- <pathspec>` already limits a `git grep` to a subtree; nothing new needs to be built.

## Implementation steps

1. In Requirement 3 at `product/plans/complete/remove-remote-child-identity.md:13`, change `` `git grep -n RemoteChildIdentity` `` to `` `git grep -n RemoteChildIdentity -- src` ``. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) as the checkpoint.
2. In Verification at `product/plans/complete/remove-remote-child-identity.md:52`, make the same substitution. Run the checkpoint again, then read the file and confirm no unscoped `git grep -n RemoteChildIdentity` command remains.

## Tests

No new tests. This is a documentation-only plan with no code changes: the only product code involved is untouched. Verify by reading `product/plans/complete/remove-remote-child-identity.md` and running both documented commands: `git grep -n RemoteChildIdentity -- src` prints nothing at the branch head, and the plan contains no unscoped grep claim. `npm --silent run check:diff -- --quiet` must stay green.

## Out of scope

- Rewriting the plan's title, prose mentions of the alias, line references, or design decisions.
- Reworking the original type removal or its codec tests.
- Documentation under `documentation/`, which is owned by `update-documentation.md`.

## Verification

`$janissary/scripts/run.mjs check-diff` passes, then `git grep -n RemoteChildIdentity -- src` prints nothing, and reading `product/plans/complete/remove-remote-child-identity.md` shows both Requirement 3 and Verification carry the scoped command with no unscoped grep claim left.
