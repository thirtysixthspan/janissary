import type { CommandInputDropHandle, EditorDropHandle, HarnessDropHandle } from './drop-handles';
import { createKeyedRegistry } from './keyed-registry';

// Where every visible drop target publishes the handle a file-navigator drag releases onto, keyed by
// the value the target writes on its own element: a harness body's `data-harness-drop` carries its
// PTY id, an editor body's `data-editor-drop` carries its tab label. The navigator reads that key
// straight off the element under the pointer, so the drop always reaches the terminal or editor the
// user released over — even with two of them visible side by side in split panes. A registry rather
// than a shared ref because the features may not import each other, and a single ref could only
// ever name one of them.

const harness = createKeyedRegistry<string, HarnessDropHandle>();
const editor = createKeyedRegistry<string, EditorDropHandle>();

export const registerHarnessDrop = harness.register;
export const harnessDropHandle = harness.lookup;
export const registerEditorDrop = editor.register;
export const editorDropHandle = editor.lookup;

// A command bar that opts in publishes under its own root element, which is the `[data-command-bar]`
// element the navigator already finds under the pointer — so a plugin tab's bar receives its own
// drop instead of the one handle the tab's command input publishes through `dropRef`.
const commandBars = createKeyedRegistry<Element, CommandInputDropHandle>();

export const registerCommandBarDrop = commandBars.register;
export const commandBarDropHandle = commandBars.lookup;
