# State that a remote web server's URL names the shell's real host, not the saved name its row shows

**Complexity: 1/10** — no production lines or files, 2 requirements, spec-only (p=2.35)

## Goal

`product/specs/serve-web.md` § Where the server runs says a remote server's URL is `http://<host>:<port>`, "naming the host the remote shell's metadata row shows". For a shell opened on a saved host the row shows the saved name, while `serve web` builds the URL from the real destination host, so the spec states the opposite of what the code does. A maintainer making the code match the spec would build the URL from a catalog label that does not resolve, breaking **Open in page tab**, **Open in browser** and **Copy URL** for every server started from a saved-host shell. Rewording the sentence to name the host the shell connected to removes that risk without changing behavior.

## Requirements

1. The section says a remote server's URL names the remote host the shell connected to, from the entry's proposal "say the URL names the remote host the shell connected to".
2. The section says that for a shell opened on a saved host the URL carries that host's stored address rather than the saved name the row shows, from the proposal "which for a shell opened on a saved host is that host's stored address rather than the saved name the row shows".

## Design decisions

- Change only the one sentence in `product/specs/serve-web.md` § Where the server runs; no code, test or help change, because the code already builds the URL from the real host (Assumptions 1–3) and `help/serve.md` makes no claim about the row.
- Leave § Metadata row as written: its `http://<host>:<port>` placeholder refers back to the corrected definition, and its "the remote host" label is still accurate as the host the row displays.

## Preserved behavior

1. A server started from a remote shell names the origin's real remote host in its URL, never the saved host name. Pinned by `serve web launches` › `joins a remote origin's channel and names its host in the URL, with no far-side check` in `src/plugins/serve/activate.test.ts`.

## Assumptions

1. `serveCommand` sets the URL host from the launch start's host: `src/plugins/serve/command.ts:76` `urlHost: origin.remote ? start.host ?? origin.workspace?.host ?? ''`.
2. The joined launch fills that host from the origin's remote target: `src/plugins/launch-tab-remote-reuse.ts:80` `host: source.remote?.host`.
3. `RemoteTarget.host` is the real destination and `hostName` is the saved name the chip shows in its place: `src/tab/types.ts:117-119` "`hostName` is the name that host was stored under and is what the chip shows in its place, while `address` and `host` keep naming the real destination".
4. The server row shows the saved name when there is one and builds its URL from the payload: `web/src/plugins/serve/ServeTabMeta.tsx:43` `capabilities.remote.hostName ?? capabilities.remote.host`.

## Existing functionality

None found.

## Implementation steps

1. In `product/specs/serve-web.md` § Where the server runs, replace "naming the host the remote shell's metadata row shows" with wording that the URL names the remote host the shell connected to, which for a shell opened on a saved host is that host's stored address rather than the saved name the row shows. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only: no code changes and no new tests. The existing test named under Preserved behavior must keep passing unchanged.

## Out of scope

- Any code, test or help change.
- Reaching a real host that is itself an ssh-config alias, which the feature plan accepts as is.
- § Metadata row and every other section of the spec.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read § Where the server runs against `serveCommand` and `RemoteTarget` and confirm the spec no longer ties the URL host to what the row shows and names the stored address for a saved-host shell.
