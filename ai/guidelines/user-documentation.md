# Writing user documentation

Write `documentation/user-documentation/` for someone using Janissary who has never read the code or specs. Use `product/specs/` as the source for observable behavior. Rewrite that material around the reader's task or question. Keep contributor detail in [developer documentation](developer-documentation.md) and follow the [writing guidelines](human-writing-guidelines.md).

## Organize by the Diátaxis framework

Choose one [Diátaxis](https://diataxis.fr) job per page before writing, based on whether the reader is acting or understanding, learning or working. Split mixed material across pages. If it must stay together, use clear headings the reader can skip between.

| Page | Reader needs | Example |
| --- | --- | --- |
| Tutorial | Step-by-step practice for a learner | Your first session with `janus` |
| How-to | A way for someone familiar with the app to finish a task | Run a workspaced agent |
| Reference | Exact syntax, options, defaults, and variants for a reader looking something up mid-task | Command syntax tables |
| Explanation | A mental model of observable behavior | How tab grouping works |

For the page that introduces a major product feature, use the [feature page template](documenting-a-feature.md).

## Lead with the goal, not the mechanism

Put what the reader can do in the first sentence. Start the real task immediately, link prerequisites, and keep each page usable on its own. Put background and reasons in an explanation or clearly marked aside.

## Examples before exposition

Give every how-to and reference page a runnable command near the top before flags and edge cases. Prefer the common invocation. Show a basic invocation, then a variant, then edge cases and errors. Prefer a worked example or exercise when it can replace passive reading. Document how to recognize and recover from errors.

## Progressive disclosure

Lead overviews and how-tos with the common case. Put complete syntax, flags, defaults, and variants in reference tables. Keep secondary detail within one link or under a later heading on the same page. Prefer one well-organized reference page when the alternative is a chain of links. Link to existing explanations instead of repeating them.

## No implementation leakage

Carry over observable behavior, public commands, flags, and verbatim error and usage messages. Keep internal source paths, symbols, modules, classes, and engineering trade-offs in contributor docs. Explain user-visible reasons from the reader's perspective.

## Conventions specific to this app's docs

Use monospace for code and for literal text the reader types or sees, including commands, flags, user-facing paths, tab labels, and key chords such as `Ctrl+R`. Match the spec's notation. Use `<arg>` for required arguments, `[arg]` for optional arguments, and `a|b` for exclusive choices. Keep commands and code selectable and copyable.

## Style rules (borrowed from the Google developer style guide)

Use second person, active voice, present tense, and sentence-case headings. Bold UI and tab elements. Put conditions before their instructions.

## Plain language and accessibility

Use short sentences with one idea each and prefer common words. Define or avoid jargon and abbreviations on first use, including `ACP`, `harness`, and `workspaced agent`. Use specific, descriptive headings. Give every screenshot and diagram alt text that conveys equivalent information.

## Visuals: use them with intent

Use screenshots and recordings for meaningful layout or interaction. Skip generic UI and use written instructions when they explain the action faster. Provide code samples and commands as text. For motion or a sequence, prefer a short, silent, loopable clip. Place each visual immediately after the relevant text, crop it to what matters, and add a caption. Follow the [sprite placement rules](documentation.md) for decorative character sprites.

## Validate it against real readers

Use page titles and headings that match readers' search terms, such as “Close a page tab.” Verify that site navigation and search surface the page using a newcomer's vocabulary.

## Treat docs as code

Update user docs and visuals in the same PR as the user-visible behavior they describe. Prefer several small, focused pages. Keep them versioned and review their changes as a diff alongside the code.

## Deciding what to document, and when

Publish a user-facing page when the behavior warrants one. Prioritize onboarding, then everyday tasks, then specialized features. Keep implementation-only detail in `product/specs/`.
