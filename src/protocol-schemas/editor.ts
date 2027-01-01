import { z } from 'zod';

export const EDITOR_SCHEMAS = {
  // Write an editor tab's buffer back to disk. `url` is the tab's `/open/<id>` ref — the server
  // resolves it through the open-file allow-list, so only explicitly opened files are writable.
  // `expectedHash` is `contentHash` (`src/editor/save-conflict.ts`) of the text the buffer last
  // matched on disk; the server refuses with `SAVE_CONFLICT_ERROR` when the file no longer holds
  // it. Omitted, the write replaces whatever is there — the overwrite prompt's own save.
  saveFile: z.object({ url: z.string(), content: z.string(), expectedHash: z.string().optional() }),
  // Sync an editor tab's in-progress (unsaved) buffer to the server as transient draft
  // state, debounced client-side after typing pauses. Never written to disk — see saveFile
  // for that. `url` identifies the tab the same way saveFile's does.
  editorSync: z.object({ url: z.string(), content: z.string() }),
  // Manually re-pull a GitHub-synced editor tab's shared workspace from origin/master (the sync
  // status icon's click action). Fire-and-forget: the result surfaces via the tab's `sync` field
  // over the next `state` broadcast(s), the same as the save-triggered sync cycle. `url` identifies
  // the tab the same way saveFile's does.
  resyncEditorTab: z.object({ url: z.string() }),
  // List the persona names available to an editor tab's `>`-led suggestion requests, for
  // Tab-completion after `>` (see product/specs/editor-tab.md). Replies (deferred) with `{ names }`.
  editorPersonas: z.object({}),
  // Fire a single-shot in-editor persona-suggestion query: prime the named persona with the
  // editor's live buffer content (including unsaved edits) and the request prompt, and reply
  // (deferred) with `{ hunks }` — the parsed edit hunks the persona proposed (empty when the
  // persona is unknown, the query fails, or it has nothing to suggest; a notification is posted
  // in each of those cases). `url` identifies the owning editor tab the same way saveFile's does.
  editorSuggest: z.object({ url: z.string(), persona: z.string(), content: z.string(), prompt: z.string() }),
  // Report that a client-side editor plugin (see product/specs/editor-plugins.md) has been disabled.
  // Editor plugins run entirely in the browser, so a failure has to reach server-owned state to be
  // seen at all — this posts the one notification line naming the plugin and the reason.
  // Fire-and-forget: the client has already stopped resolving that plugin's chords and needs no
  // answer. `url` identifies the editor tab the chord was pressed in, the same way saveFile's does.
  editorPluginFailed: z.object({ url: z.string(), plugin: z.string(), reason: z.string() }),
  // Set an editor tab's file name (the thing renaming the tab label sets literally). `url`
  // identifies the tab the same way saveFile's does. Fire-and-forget: the renamed view reaches
  // the client over the next `state` broadcast, like any other server-side tab change.
  renameEditorFile: z.object({ url: z.string(), name: z.string() }),
  // The metadata row's commit-to-origin icon: the save already happened client-side; stage the
  // one file, commit, rebase onto `origin`, and push the current branch. Fire-and-forget — the
  // state reaches the client as `editor.commit` over subsequent `state` broadcasts. `url`
  // identifies the tab the same way saveFile's does.
  commitEditorFile: z.object({ url: z.string(), message: z.string() }),
};
