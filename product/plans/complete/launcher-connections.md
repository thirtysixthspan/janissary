# Open Connections from the launcher

**Complexity: 2/10** — Three added lines across two production files and two requirements (p=3.72).

## Goal

Give users a direct way to open the app-wide connections list from the launcher's built-in command rail.

## Requirements

1. The built-in rail shows a **Connections** row with a recognized link icon, satisfying “add a link to the connections tab on the launch tab menu.”
2. Confirming **Connections** opens or focuses the app-wide connections tab in the center strip, satisfying “a link to the connections tab.”

## Design decisions

- Place **Connections** after **Sessions** so related lists are adjacent. Use the bare `connections` command for the usual center placement, based on [assumption 1](#assumptions).
- Add the row to the shared defaults so launcher fallback and newly created configuration files use the same entry.
- Use the link icon already associated with connections in the app.

## Preserved behavior

1. A home launcher file still replaces the project file and drives the entire rail. `replaces the project's file with the user's own when one exists` guards against built-in entries being added to a configured rail.
2. Re-running `janus init` preserves a launcher file the user already has. `seeds launcher defaults once and preserves a launcher file on later init` guards against rewriting existing configurations.
3. Command rows still require confirmation before dispatch. `dispatches the line the entry resolves to when a command is clicked twice` in `LauncherTab.test.tsx` guards against dispatch on the first click.

## Assumptions

1. `product/specs/connections-tab.md:7` says “Bare `connections` opens or focuses it” and returns it to the center if it was docked.
2. `src/plugins/launcher/commands-file.ts:55` uses `resolveSource` to pick the effective configuration. The new entry belongs to the built-in list governed by that policy.

## Existing functionality

1. `src/plugins/launcher/commands-file.ts:10` defines `DEFAULT_LAUNCHER_COMMANDS` for both the built-in rail and new configuration files.
2. `src/plugins/launcher/activate.ts:170` calls `dispatchLineWithOutput(entry.command)` when a command row is confirmed.
3. `web/src/plugins/launcher/launcher-icons.ts:19` defines `ICONS` for configured glyph names.

## Implementation steps

1. Update the default command order test in `src/plugins/launcher/commands-file.test.ts` alongside the entry in `src/plugins/launcher/commands-file.ts`. Register the link glyph in `web/src/plugins/launcher/launcher-icons.ts`. Run `$janissary/scripts/run.mjs check-diff` through the quiet package command.
2. Add a regression test for the glyph in `web/src/plugins/launcher/launcher-icons.test.ts`. Run `$janissary/scripts/run.mjs check-diff` through the quiet package command and update `product/specs/launcher.md`, the launcher help page and command row, and the launcher user guide.

## UI design

1. The existing launch-command listbox shows **Connections** with a link icon between **Sessions** and **Conversations**. The row uses the existing hover tooltip, focus, selection, and confirmation behavior, including `Enter` to run it. The connections tab opens in the center strip.

## Tests

- Extend the expected order in `src/plugins/launcher/commands-file.test.ts` to cover the new row, glyph name, and command.
- In `web/src/plugins/launcher/launcher-icons.test.ts`, verify the link name resolves to the link glyph instead of the fallback.
- Exercise confirmation and opening the singleton connections tab in the scratch app.

## Out of scope

Migration of existing `launcher.json` files and changes to connections commands or tab behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`. In a scratch project with no launcher config, run `launcher` and find **Connections** after **Sessions**. Click once to highlight it, then press `Enter` and verify the connections list opens in the center strip. Confirm it again and verify there is still one connections tab. A missing row, immediate navigation on the first click, or a duplicate connections tab would fail this check.
