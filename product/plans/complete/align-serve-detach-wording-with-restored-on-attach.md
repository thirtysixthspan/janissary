# Align the serve plugin's Detach wording with the restoredOnAttach rule

**Complexity: 1/10** — comment-only production change: ~3 added lines, 1 file, 2 requirements (p=2.95)

## Goal

Detach decides which plugin tabs to close before it parks a remote session by asking `restoredOnAttach`, not by whether a plugin declares `reattach`. The tab-plugins spec and the serve activation comment still give the missing `reattach` as the reason a web server tab is closed on Detach. That would lead a maintainer who adds a `reattach` to the serve plugin to expect Detach to spare its tabs. This plan rewords both so they name the rule the code reads. No behavior changes.

## Requirements

1. `product/specs/tab-plugins.md` § Bundled serve plugin no longer says a remote server tab is closed on Detach because the plugin "declares no `reattach`". Instead it says Attach does not bring a server tab back, so Detach closes a remote server tab before it parks the session, following the wording of `product/specs/remote-server.md` § Lifecycle and cleanup ("A plugin tab whose terminal Attach cannot bring back is the exception…"). Source: the backlog entry's Proposal.
2. The header comment in `src/plugins/serve/activate.ts` says the plugin has no `reattach`, and that Detach stops its servers because `restoredOnAttach` in `src/sessions/restore-tabs.ts` does not name it. Source: the backlog entry's Proposal.

## Design decisions

- Keep the spec free of code identifiers, per the spec convention of describing user-visible behavior only. The spec sentence therefore states the behavior (Attach does not bring a server tab back, so Detach closes it first) and links to [[remote-server]] for the rule, rather than naming `restoredOnAttach`.
- Name `restoredOnAttach` and `restore-tabs.ts` in the code comment, since that is where a maintainer needs the pointer.

## Preserved behavior

1. Detach closes a terminal-owning plugin tab that Attach cannot restore before it parks the session. A regression would park the session with a server still running and no tab. Pinned by `src/sessions/actions.test.ts` "closes a terminal-owning plugin tab Attach cannot restore before parking, and the shell after".
2. The serve activation still contributes `serve web` and launches servers as before. Pinned by `src/plugins/serve/activate.test.ts` "starts python3 in isolated mode on port 0, confined to the origin's clone, and prints nothing".

## Assumptions

1. Detach's early close filters on `!restoredOnAttach(tab.plugin.id)` at `src/sessions/actions.ts:100`.
2. `restoredOnAttach` names only `RESTORED_PLUGIN = 'shell'` at `src/sessions/restore-tabs.ts:12`.
3. The stale spec sentence, "It declares no `reattach`, so a remote server tab is closed before a Detach parks its session and is not restored on Attach.", is at `product/specs/tab-plugins.md:299`.
4. The stale comment, "No `reattach`: a server is not brought back on Attach, and Detach stops it.", is at `src/plugins/serve/activate.ts:7`.

## Existing functionality

1. `product/specs/remote-server.md:586` "A plugin tab whose terminal Attach cannot bring back is the exception" gives the wording to follow.
2. `src/sessions/actions.ts:91` comment "Attach brings back only the processes of the plugins `restoredOnAttach` names" gives the pointer form for the code comment.

## Implementation steps

1. Replace the sentence in `product/specs/tab-plugins.md` § Bundled serve plugin with one saying Attach does not bring a server tab back, so Detach closes a remote server tab first, while the transport is up, before it parks the session, with a link to [[remote-server]].
2. Reword the header comment in `src/plugins/serve/activate.ts` as Requirement 2 states. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: the change is wording only, in a spec and a code comment. The existing `runSessionAction detach` tests in `src/sessions/actions.test.ts` and `src/plugins/serve/activate.test.ts` must keep passing untouched. Verify the documents by reading them.

## Out of scope

- Any change to which plugins Attach restores or Detach closes.
- `documentation/` pages, which `update-documentation.md` owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and expect it to pass. Read `product/specs/tab-plugins.md` § Bundled serve plugin and `src/plugins/serve/activate.ts`. Confirm that neither gives a missing `reattach` as the reason for Detach's close, and that both agree with `product/specs/remote-server.md:586`. If either still ties the close to `reattach`, the edit is incomplete.
