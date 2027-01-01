# Split the file-navigator view types out of src/tab/types.ts

**Complexity: 5/10** — ~120 added production lines (the moved block plus per-importer import lines), 23 production files edited, 5 requirements, 0 new test scenarios, 1 new module (p=5.27)

### Goal

`src/tab/types.ts` is a 427-line leaf module that nearly every server module imports, and the file-navigator view definitions are its largest self-contained block, about a third of it. Every editor or navigator feature edits that one file, so unrelated changes collide in it and reviewers must scroll past navigator shapes to reach the tab record itself. Move those six type definitions into their own leaf module beside `harness-view.ts`, which was extracted for the same reason, leaving `EditorView`, the transcript payload types, `TabRuntime`, and `Tab` behind for later extractions.

### Requirements

1. `FileNavigatorDetail`, `FileNavigatorRestoreHint`, `FileNavigatorRow`, `FileNavigatorPullStatus`, `FileNavigatorCommitStatus`, and `FileNavigatorView` are defined in a new `src/tab/file-navigator-view.ts`, moved verbatim including their comments, and that module imports only types (it needs `RemoteTargetView` from `src/protocol/tab.ts`), preserving the leaf-module rule stated in the header of `src/tab/types.ts`.
2. `src/tab/types.ts` no longer defines the six types; it imports `FileNavigatorCommitStatus` (for `EditorView.commit`) and `FileNavigatorView` (for `Tab.files`) locally from the new module. It does not re-export them: the ESLint re-export ban outside the public entry points (see Assumptions) makes a forwarding re-export there a lint error, so instead every existing importer is updated in this change to import the moved names from their defining module, following the `harness-view.ts` precedent and the direct-import rule.
3. The `src/protocol.ts` re-export points at the new module, as it already does for `HarnessView`, so the web client's `@shared/protocol` imports of the six names are unchanged.
4. No runtime code changes anywhere: the move is type-only, no behavior moves, and no other type (`EditorView`, transcript payloads, `TabRuntime`, `Tab`) is extracted in this increment.
5. The changed paths pass lint, typecheck, and the existing test suites through `$janissary/scripts/run.mjs check-diff`; a missed import update surfaces as a named typecheck error at that importer.

### Design decisions

- Update importers to import the six names from `file-navigator-view.ts` rather than re-exporting them from `types.ts`, because `eslint.source-syntax.mjs` bans `export … from` outside `reexportExemptions` and `src/tab/types.ts` is not one, and because `ai/guidelines/imports-and-barrel-files.md` requires importing each symbol from the file that defines it and leaving no forwarding re-export when moving a symbol (linked from Assumption 2). This departs from the backlog entry's re-export wording, which would fail lint; the net effect the entry wants (importers keep working, leaf rule preserved) is kept.
- Keep the definitions byte-for-byte, comments included, in the new module, changing only their location and adding the one type import they need, so the diff is auditable as a pure move.
- Point the `src/protocol.ts` export line for the six names at `./tab/file-navigator-view.js` in the same way the adjacent `HarnessView` line already points at `./tab/harness-view.js`, since `src/protocol.ts` is the one legitimate re-export exception and the client's only door to these types.

### Preserved behavior

1. A file navigator's rows still list directories before files with the same ordering and exclusions; the regression that must never occur is the resequencing of a tree after a type-only move breaks a row builder's import. Representative existing test: `lists directories before files, case-insensitive alpha within each` in `src/file/navigator/index.test.ts` must keep passing.
2. Row stats still attach only the value the current detail mode needs, for every `FileNavigatorDetail` mode; the regression is a detail mode failing to typecheck or behaving as `name` after the union moves. Representative existing test: `attaches only the value the current mode needs` in `src/file/navigator/stats.test.ts` must keep passing.
3. The wire contract still exposes all six file-navigator view types through `@shared/protocol`; the regression is the web client losing a name when the `src/protocol.ts` re-export is edited. Representative existing test: the client typecheck and the file-navigator suites under `web/src/file-navigator/`, run for the changed paths by check-diff, must keep passing.

### Assumptions

1. `src/tab/types.ts:120` is `commit?: FileNavigatorCommitStatus;`, quoted as `commit?: FileNavigatorCommitStatus`, inside `EditorView`, so `types.ts` must import `FileNavigatorCommitStatus` locally from the new module; a re-export alone would not bind the name in-file (and is lint-banned anyway, per Requirement 2).
2. `eslint.source-syntax.mjs:12` is `const reexportExemptions = ['src/protocol.ts', 'src/plugins/api/index.ts', 'src/plugins/fixture-v1/activate.ts'];`, quoted as `reexportExemptions`, and `src/tab/types.ts` is not in it, so a forwarding re-export in `types.ts` would fail lint; `eslint.test-lint.mjs:17` defines the ban as `ExportNamedDeclaration[source]`.
3. `src/protocol.ts:19` is `export type { HarnessView } from './tab/harness-view.js';`, quoted as `from './tab/harness-view.js'`, the precedent shape for pointing the public re-export at a leaf module beside its final home in `types.ts`.
4. `src/tab/types.ts:8` is `import type { RemoteTargetView } from '../protocol/tab.js';`, quoted as `RemoteTargetView`, the only external type the `FileNavigatorView` block references, so the new module needs exactly that one type import.

### Existing functionality

1. The six definitions in `src/tab/types.ts:137` onward, under the comment `// Which per-row detail a file navigator shows to the right of each name`, are the block to move; no mechanism beyond the type definitions themselves is reused.
2. `src/tab/harness-view.ts:9` (`export type HarnessView = {`) is the extracted-leaf precedent: a type-only module beside `types.ts` that `types.ts` imports locally (`src/tab/types.ts:13`, `import type { HarnessView } from './harness-view.js';`) and that `src/protocol.ts` re-exports.
3. `src/protocol/tab.ts:3` already imports `HarnessView` from `../tab/harness-view.js`, the pattern each updated importer follows for the six names.

### Implementation steps

Create `src/tab/file-navigator-view.ts` holding the six definitions verbatim (comments included) plus the single `import type { RemoteTargetView } from '../protocol/tab.js';` they need, and delete the block from `src/tab/types.ts`, adding a local `import type { FileNavigatorCommitStatus, FileNavigatorView } from './file-navigator-view.js';` for `EditorView.commit` and `Tab.files` (build command: `$janissary/scripts/run.mjs check-diff`). Then update every server importer of the six names to import them from their defining module (relative form per file location, `.js` extension kept), leaving other names from `types.ts` where they were, and update the two colocated tests that import the moved names (build command: `$janissary/scripts/run.mjs check-diff`). Finally point the `src/protocol.ts` re-export of the six names at `./tab/file-navigator-view.js`, removing them from the `./tab/types.js` line, so `@shared/protocol` consumers are untouched (build command: `$janissary/scripts/run.mjs check-diff`).

### Tests

Type-only move with no behavior change, so no new tests and no test scenarios to add. Verification is that the existing suites for the changed paths pass unchanged through `$janissary/scripts/run.mjs check-diff`: notably `src/file/navigator/index.test.ts`, `src/file/navigator/stats.test.ts`, and the web file-navigator suites typechecking against `@shared/protocol`. The typechecker is the test for a missed import: any importer left pointing at `types.ts` for a moved name fails by name.

### Out of scope

- Extracting `EditorView`, the transcript payload types, `TabRuntime`, or `Tab` from `src/tab/types.ts`; those stay for later increments, and the file remains over the size guideline until they land.
- Re-exporting the six names from `src/tab/types.ts` (lint-banned there, per Assumption 2) or adding any new exception to `eslint.source-syntax.mjs`.
- Any runtime, behavior, spec, help, or documentation change: nothing a user can observe changes, so no spec or docs update is needed for this refactor.

### Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) and confirm it is clean, which lints (including the re-export ban and the leaf's type-only imports), typechecks both projects, and runs the tests for the changed paths. By reading the diff, confirm the six definitions appear in `src/tab/file-navigator-view.ts` word-for-word as they stood in `types.ts` (comments included), that `types.ts` imports only the two names it still references, that no `export … from` was added outside `src/protocol.ts`, and that the `src/protocol.ts` line now re-exports the six names from the new module; the move is incomplete if typecheck names any importer still expecting a moved name from `types.ts`, or if any runtime line changes.
