# Agent Characters in Documentation

Decorative pixel-art Janissary characters appear throughout the user documentation (`documentation/user-documentation/`) as floated sprites that body text wraps around. They add visual rhythm and personality but must follow strict rules so they stay decorative rather than distracting.

## Source images

The finished sprites live in `documentation/public/agents/` as `<name>-<facing>.png`, already trimmed to the figure, and the docs site serves them from there as they are. The documentation roster is seventeen characters: `ahmed`, `aslan`, `bilal`, `cavus`, `demir`, `dogan`, `ekrem`, `fariz`, `hakim`, `hamza`, `idris`, `mahir`, `malik`, `orhan`, `selim`, `tahir`, and `yusuf`.

The character prompts, the original renders, and the untrimmed sprites live in `agent-images/` in the [`janissary-demos`](https://github.com/thirtysixthspan/janissary-demos/tree/master/agent-images) repository. Never commit an original render to this repository: each one is about 1 MB, and every workspace clone downloads it.

## Allowed facings

Only three facings are used in documentation:

| Facing | Filename suffix | View description |
|---|---|---|
| `south` | `-south.png` | Front-facing, toward the viewer |
| `south-east` | `-south-east.png` | Three-quarter view, turned slightly right |
| `south-west` | `-south-west.png` | Three-quarter view, turned slightly left |

**Never use `east` or `west` facings.** Those are complete side views and look flat and unnatural at the small display size used in docs.

## Characters used

All seventeen roster characters listed above are used as inline sprites. The animated `archer-firing.gif` must not appear anywhere in the documentation.

## Placement rules

### Count per page

- **1 character** on short pages (under ~30 lines)
- **2 characters** on medium pages (~30–50 lines)
- **3 characters** on long pages (over ~50 lines)

Every page gets at least 1 character. Never place more than 3 characters on a single page, regardless of length.

### Neighboring content

A character sprite must be placed **only next to normal paragraph text or headings** (H1–H4). Never place a character adjacent to:

- Code blocks (fenced or indented)
- Screenshots or other images
- Tables
- Bullet or numbered lists
- Blockquotes
- A horizontal rule (`---`) immediately below it — the float can cross over the rule instead of resolving cleanly, so leave a plain paragraph or heading between a sprite and the next `---`

The generated Shell Command Reference pages are the exception to the per-page count rule: each gets exactly one sprite, added by the docs build, whatever its length. Do not put an `<img>` tag in a command help page.

The sprite floats into the body text, so it needs flowing prose beside it to wrap naturally. A character wedged against a table or code block creates an awkward gap.

### Position in the page

Place the character between two block-level elements (heading + paragraph, or paragraph + paragraph, or paragraph + heading). The character tag sits on its own line with a blank line above and below:

```markdown
## Section heading

<img class="agent-float" src="/agents/tahir-south-west.png" alt="" />

Paragraph text that wraps around the sprite...
```

### Alternating sides

Use the `left` class to float a character to the left instead of the default right. Alternate sides across a page when using multiple characters — one right, one left — so the visual weight balances. The CSS class is `agent-float left` for left-floated, `agent-float` alone for right-floated.

### Vary characters across pages

Don't use the same character on consecutive pages in the sidebar order when you can avoid it. Spread the seventeen roster characters across the documentation so the reader sees variety.

## Adding or changing a character

1. Pick the character and facing from `documentation/public/agents/<name>-<facing>.png`.
2. Reference it as `/agents/<name>-<facing>.png` in the markdown.
3. To add or redraw a character, follow the [generation instructions](https://github.com/thirtysixthspan/janissary-demos/blob/master/agent-images/agent-generation-query.md) in the `janissary-demos` repository and commit the prompt and renders there. Then crop the transparent padding from each finished sprite with `magick <source>.png -trim +repage <name>-<facing>.png` and commit only the cropped file here.
4. Place the `<img>` tag following the placement rules above.

## Build pipeline

VitePress copies everything under `documentation/public/` into the site unchanged, so the sprites need no build step. A missing sprite does not fail the build, so check that each file you reference exists.

Run `npm run docs:dev` to preview changes locally, or `npm run docs:build` to verify the production build.

# Help Command Table

The **Commands** table in `help/commands.md` is kept in alphabetical order by command name. A row's name is the first word inside its first backticks, so `newfile <file>` sorts as `newfile`, and names compare without regard to case. When you add a command, put its row in its alphabetical place rather than at the end, and when you rename one, move its row. `src/commands.test.ts` reads the table through `help commands` and fails when a row is out of order or a command does not have a matching page in `help/`. The docs site's **Shell Command Reference** group generates one page from each command page in `help/`; edit that source page, never a generated copy under `documentation/`.
