# Documenting a feature

Use this template for the page that introduces a major product feature, such as Tabs. The page shows a new user what the feature is and the most significant things they can do with it. It pairs a demo video with a short written tour of the same ground.

A feature page is not exhaustive documentation. Each section goes one step past the video and stops there. Edge cases, error messages, and complete syntax belong on a detail page in the sidebar's [In-depth documentation group](#in-depth-documentation), which the feature page can point to.

## Audience

The two kinds of page serve different readers:

- **Feature page:** new users. Assume no knowledge of Janissary, and help them see what the feature is for. Someone reading a section has probably watched the video and wants to know a little more about that topic.
- **Detail page:** active users. Assume they know the feature and use it already, and give them the exact detail they came to look up.

## Template

```md
# Tabs

<DocVideo name="use-tabs" />

Two or three short paragraphs that say what the feature is, why you'd use it, and how it fits into Janissary.

## First aspect of the feature

What you can do and why it helps, with one example.

One step deeper: how it behaves, what else it can do, and what to expect when you use it.

See [Renaming a tab](/user-documentation/in-depth/tabs#renaming-a-tab) for what each kind of tab does with a new name.

## Second aspect of the feature

The same again, in the order the video shows them.

## Learn more

- [Tabs in depth](/user-documentation/in-depth/tabs): every tab command, limit, and exception.
```

## Title

Use the feature's plain name, such as `Tabs`. Match the page's name in the sidebar.

## Demo video

Put the video directly under the title, before any text. Every feature page has one.

- Show the ways to use the feature, and let that be the subject. Don't build the video around finishing a piece of work.
- Run it as one continuous tour, without chapters.
- Cover every aspect that has a subsection on the page.

Make the video with the [create-a-demo task](../tasks/documentation/create-a-demo/task.md), which goes from the topic to this page and asks the user to approve each step. To do it by hand, write the demo script for the [recording task](../tasks/documentation/record-demo-from-script/task.md), then add the finished video by following "Videos" in the [contributor documentation](../../documentation/developer-documentation/documentation.md). The docs build fails on a video name that isn't in the site's list, so add the `DocVideo` tag in the same change that lists the video.

## Overview

Assume the reader hasn't watched the video. Say what the feature is in the first sentence, then what it lets them do. Define any Janissary term the first time it appears. Leave commands and options to the subsections.

## Subsections

Give each significant aspect of the feature its own level-two heading.

- Include an aspect only when the video discusses it. If an aspect belongs on the page but isn't in the video, add it to the demo script first.
- Follow the video's order, so a reader can move between the two.
- Name the heading after what the reader can do or see, such as "Group related tabs".
- Add one short example or one screenshot when it helps.

Build each subsection in three parts:

1. **The basics.** A paragraph or two on what the reader can do and why it helps. This covers the same ground as the video, for someone who skipped it.
2. **One step deeper.** One more paragraph for a reader who has watched the video and wants to know more about this topic. Explain what the video had no time for: how the feature behaves, a second way to do the same thing, or something that would otherwise surprise them. It can add facts the video doesn't mention, as long as they're about the same topic.
3. **A link to the detail.** When the detail page has a section on the topic, end with a sentence that links straight to that section, not to the top of the page. Say what the reader will find there. Link to two sections when the topic is split between them.

The deeper paragraph may repeat facts from the detail page. Write them again in plain words for a new user rather than copying the text, and check them against the detail page so the two agree. Choose the few facts most people will use, and leave the rest to the link.

## In-depth documentation

When a feature needs more than the high-level tour, put the rest on a separate detail page. All detail pages live together in one sidebar group, "In-depth documentation", rather than beside their feature pages.

- Save the page in `documentation/user-documentation/in-depth/`, and add it to the "In-depth documentation" group in `documentation/.vitepress/config.mts`. Create the group with the first detail page.
- Title it after the feature, such as "Tabs in depth", so search results tell the two pages apart.
- Write for active users. Skip the introduction to the feature and go straight to the detail.
- Cover the complete behavior: full syntax, options, defaults, limits, edge cases, and errors. The page doesn't need a video, and it can cover aspects the video doesn't mention.
- Link back to the feature page near the top, for a reader who arrives there first.
- When you shorten an existing page into a feature page, move its detail to the detail page rather than deleting it. Then update links that point to a moved section.

Link to the detail page in two places. Each subsection ends with a link to its matching section, and the feature page ends with a short "Learn more" section that links to the whole page and says in one line what the reader will find there. Leave both out when there is no detail page.

When you rename or remove a section on the detail page, update the feature page links that point to it.

## Landing page section

The landing page, `documentation/index.md`, shows each feature video beside a short pitch that links to the feature page. Add a section there in the same change that puts a new video on its feature page. The video at the top of the landing page shows a whole workflow rather than one feature, and it isn't part of this pattern.

Copy this block, including its blank lines, which Markdown needs inside the `div` tags:

```md
<div class="feature-row">
<div class="feature-text">

## Title that says what the reader can do

One sentence that says what the feature is.

One paragraph that says how it works and what else it can do.

[Learn more about tabs](/user-documentation/getting-started/tabs)

</div>
<DocVideo name="use-tabs" />
</div>
```

Write for someone who has never seen Janissary and is deciding whether to care. Each part goes one level deeper than the one before, so a reader can stop after any of them and still have learned something true and useful:

1. **Title.** Say what the reader gets, as a short instruction of about five to seven words, such as "Put several agents to work at once". Don't use the feature's name alone. "Agents" means little to a newcomer.
2. **One sentence.** Say what the feature is and why it helps, in about 20 words. Use everyday words, and name familiar things, such as Claude Code or web pages, over Janissary terms.
3. **One paragraph.** In about 75 to 95 words, start with how the feature works, then give the three to five abilities that matter most to a new user. Be concrete: "find a line by typing a few letters of it" says more than "powerful search". End with what the reader can do once the basics aren't enough.
4. **Link.** Write `Learn more about <feature>`, and link to the page that shows the same video.

Leave out commands, key presses, options, and limits, which belong on the feature page. Explain a Janissary term in plain words or avoid it: say "its own copy of your project", not "workspace clone". Check every claim against the feature page, and say only what is true with the default settings.

Put the new section after the existing ones unless the user chooses another place. The styles in `documentation/.vitepress/theme/custom.css` set the layout and swap the sides from row to row, so a new section needs no styling of its own. Leave `autoplay` off the `DocVideo` tag, because only the video at the top starts by itself.

In the same change, add the section to the list in `product/specs/docs-videos.md` and to the expected rows in `scripts/docs-landing-page.test.mjs`. Then build the docs and look at the page at a desktop and a phone width.

## Related guidelines

Follow [Writing user documentation](user-documentation.md) for style and accessibility, and [Agent characters in documentation](documentation.md) for sprites. In Diátaxis terms, a feature page is an explanation and its detail page is a reference. Its narrated video is an exception to that guide's preference for short, silent clips.

## Before you finish

- The page has a title, a video, an overview, and subsections, in that order, then "Learn more" when there is a detail page.
- Every subsection except "Learn more" is discussed in the video, and every aspect in the video has a subsection.
- Someone new to Janissary can follow the overview without opening another page.
- Every subsection except "Learn more" has a paragraph that goes one step past the video, and it agrees with the detail page.
- Every subsection with a matching section on the detail page ends with a link straight to it, and each link lands on the right heading.
- Nothing on the page is there only for completeness.
- The landing page has a section for the feature, with the same video and a link to this page.
- Any detail page is written for active users and doesn't repeat the feature page's introduction.
- Any detail page is in the "In-depth documentation" sidebar group, and the two pages link to each other.
