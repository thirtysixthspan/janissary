# State in the serve help page that Detach is refused when only web server tabs hold the session

**Complexity: 1/10** — help-only edit: 0 production lines or files, 4 requirements, no test scenarios (p=2.71)

## Goal

The last note in `help/serve.md` says Detach stops a remote web server and closes its tab, and stops there. The Detach repair on this branch added a second case: when the shell that launched the servers has closed and only web server tabs hold the session, Detach is refused with a notice and the servers keep running. The spec and the code both state that case; the in-app help does not. A user who trusts the help can press Detach on a server tab, walk away, and leave a server listening on all interfaces. This plan brings the help note in line with `product/specs/serve-web.md` § Detach and Attach.

## Requirements

1. The **Detach** note in `help/serve.md` says that when only web server tabs hold the session, because the shell that launched them has closed, Detach is refused with a notice and the servers keep running until their tabs are closed. From the backlog entry: "The sentence says that when only web server tabs hold the session, because the shell that launched them has closed, Detach is refused with a notice and the servers keep running until their tabs are closed."
2. The note says Detach works from a server tab's own row as from the shell's. From the backlog entry: "It can also say Detach works from a server tab's own row as from the shell's."
3. The note stays user-facing and names no code identifiers. From the backlog entry: "Keep the wording user-facing and free of code identifiers."
4. The note keeps its existing statements that Detach stops a remote web server and closes its tab, and that Attach does not bring it back.

## Design decisions

- Edit only the existing **Detach** bullet at the end of the **Notes** list rather than adding a new bullet, so the Detach behavior stays in one place, as the proposal asks ("Extend the **Detach** note").
- Follow the spec's wording for the refusal case (`product/specs/serve-web.md` § Detach and Attach) so the help and spec say the same thing, and add the remedy of closing the tabs, which matches the refusal text "close them to end it."
- Leave the spec, code, and tests unchanged: the spec already states the case and `detach` in `src/sessions/actions.ts` already implements it (see Assumptions 1 and 2).

## Preserved behavior

1. Detach of a session held only by server tabs is refused and closes nothing; a regression would close the server tabs or park the session with no tab to attach by. Pinned by `runSessionAction detach › refuses with a reason and closes nothing when only server tabs hold the session` in `src/sessions/actions.test.ts`.
2. Detach pressed on a server tab's own row parks the session as from the shell's row; a regression would refuse or skip parking from the server row. Pinned by `runSessionAction detach › parks the session when Detach is pressed on the server tab it closes first` in `src/sessions/actions.test.ts`.

## Assumptions

1. The refusal exists and its notice reads "cannot be detached — none of its tabs can be brought back by Attach; close them to end it.": `src/sessions/actions.ts:125` `if (early.length === entry.labels.size)` and `src/sessions/actions.ts:128`.
2. The spec already states the case: `product/specs/serve-web.md` § Detach and Attach, "When only web server tabs hold the session, because the shell that launched them has closed, Detach is refused with a notification saying none of its tabs can be brought back by Attach, and the servers keep running."
3. No test pins the wording of `help/serve.md`'s notes; `src/commands.test.ts` checks only the Commands table order and that each command has a page.

## Existing functionality

1. The **Detach** note in `help/serve.md`: "**Detach** stops a remote web server and closes its tab; **Attach** does not bring it back." It is extended in place.

## Implementation steps

1. Extend the **Detach** bullet in `help/serve.md` with the server-row case and the refusal case. Build command: `$janissary/scripts/run.mjs check-diff`. The note reads roughly: "**Detach** stops a remote web server and closes its tab, whether pressed on the server tab's row or the shell's; **Attach** does not bring it back. When the shell that launched the servers has closed and only web server tabs hold the session, Detach is refused with a notice and the servers keep running until you close their tabs."

## Tests

Documentation-only plan with no code changes. No tests are added; verify by reading `help/serve.md` against `product/specs/serve-web.md` § Detach and Attach. Preserved behavior entries 1 and 2 keep passing unchanged.

## Out of scope

- Any change to Detach behavior, its notice text, or its tests.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, owned by `update-documentation.md`.
- The spec, which already states the case.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the **Detach** note in `help/serve.md` beside `product/specs/serve-web.md` § Detach and Attach and confirm both state that Detach works from the server tab's row, that a session held only by server tabs is refused with a notice, and that the servers keep running. The edit is incomplete if the help still describes only the stop-and-close case, or if it names a code identifier.
