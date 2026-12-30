# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Let the diff tab own whether each file is open, closed or showing in full, so its arrow keys stop reading and clicking the page to find out.
Complexity: 5/10, Risk: 4/10
In `web/src/plugins/diff/DiffTab.tsx`, `handleFileArrow` finds the selected file by its position among the `.diff-file` elements, reads `aria-expanded` from its button, and then either clicks that button or sends a made-up double-click to the header. The state it is after is `flipped`, which is local to `web/src/plugins/diff/FileEntry.tsx` along with the rule in `cycleView`. Add a pure `web/src/plugins/diff/file-view.ts` holding `FULL_FILE_CONTEXT` and `isFullFileContext` from `FileViewControl.tsx`, the rule for which files start closed, and a function that takes a file and whether it is closed and returns the next step. Add `web/src/plugins/diff/useFileViews.ts`, which keeps the user's choice for each file and offers `isCollapsed`, `flip` and `cycle`. Call it in `DiffTab.tsx`, pass each `FileEntry` its state and callbacks, and have the arrow keys call the hook. Key the stored choices by root, source and path, as the `FileEntry` key does now, so changing the source still resets them. Keep the present behavior: Left only closes, as a header double-click does, without asking the server to drop the full file, and Right does nothing to a file whose `expandingContext` is set. A request refused after a key press must still show its message in that file's header, so have the hook keep the refused error for each file and pass it down, and leave the expression that formats it in `FileViewControl.tsx`, because the entry about the shared error-text helper changes it there. `web/src/plugins/diff/DiffTab.test.tsx` covers the keys, the button and the double-click, and `unified-review.test.tsx` covers the button. `split-styles.test.tsx` and `diff-syntax.test.tsx` render `FileEntry` directly and will need the new props. Add tests for `file-view.ts`.
§6 (hooks are the seam between logic and view) says to lift shared state to a common owner, and §5 (components render, they do not decide) keeps rules like this one out of components. Here the parent needs the child's state and gets it from class names, an ARIA attribute and element order. Renaming a class, adding a second button or drawing the files in another order would break the arrow keys without a type error. The rule for what comes next can't be tested without rendering a whole file. Any new shortcut, such as closing every file, would have to click its way through the page as well.
Two paths close a file today and they differ: the button also asks the server to drop the full file, while the double-click and the Left key don't. Merging them by accident would change what the next Right press shows. The stored choices will now outlive a file that leaves the list and comes back, where today the entry is unmounted and forgets, so drop choices for paths that are no longer listed. The scroll position saved around a full-file request stays in `DiffTab.tsx` and still depends on the order of those updates.

## deferred


## declined
