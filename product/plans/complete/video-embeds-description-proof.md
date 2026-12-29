# Name the code and tests behind the video embeds pull request description

**Complexity: 1/10** — 0 production lines, 0 production files, 4 requirements (p=2.71)

## Goal

The description of pull request 2823 states build results, landing page behavior, screenshot contents and expected results without saying what proves them. A reviewer has to find each code path again, and can't tell which results a test pins and which rest on a manual check. Add those references to the description.

## Requirements

1. Each behavior example names the function or test that proves it. From the entry: 'The "Behavior examples" section (both build transcripts and the three numbered landing page examples)'.
2. Each screenshot caption names the source of what the image shows. From the entry: 'all three "Screenshots" captions'.
3. Each of the twelve verification steps names the proof of its expected result. From the entry: 'every Do/Expect pair in the twelve "How to verify" steps'.
4. A result that no test covers says so. From the entry: "for those claims the description would have to name the code".

## Design decisions

- Name files, functions and test titles instead of line numbers. Later repairs on this branch will move the lines.
- Add references beside the existing claims and leave every existing sentence as written, because the review found no false expected result.
- Quote parameterized test titles as they appear in the source, with `%s`, so a search finds them.
- Change no code, test or spec. The other recorded entries own the missing component tests and the behavior repairs.

## Preserved behavior

None found

## Assumptions

1. The unknown-name failure comes from `findVideo` at `documentation/.vitepress/videos.ts:19`: `throw new Error`, with the message `No video named "${name}".`.
2. Playback behavior lives in `startVideo` at `documentation/.vitepress/video-player.ts:84`: `export function startVideo(options: VideoOptions): () => void`.
3. The reduced motion check is in the component at `documentation/.vitepress/theme/DocVideo.vue:45`: `matchMedia("(prefers-reduced-motion: reduce)")`. No test imports that component.

## Existing functionality

1. `scripts/docs-video-player.test.mjs:98` covers starting, captions, scrolling, the end of playback and a failed player script: `describe('starting a video'`.
2. `scripts/docs-video-captions.test.mjs:9` covers the video list and the caption reader: `describe('findVideo'`.
3. `scripts/docs-landing-page.test.mjs:9` covers the landing page's source text: `describe('the landing page'`.

## Implementation steps

1. Remove the resolved entry from `product/backlog/pull-request.md` and leave the other entries unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. After the push, add the references to the live description's "Behavior examples", "Screenshots" and "How to verify" sections. A step then ends with a line such as "Proof: `handleVisibility` in `video-player.ts`, asserted by ...". Run `$janissary/scripts/run.mjs check-diff` before the push, since the description is not a file on the branch.

## Tests

This is a documentation-only change with no code changes, so it adds no tests. Run the three existing `scripts/docs-*.test.mjs` files the description cites, and verify the references by reading them.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including the missing component tests.
- The description's title, "Summary" and "What" sections, and the wording of its existing claims.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the live description beside `documentation/.vitepress/` and the three test files. Every named function and test title must exist, and each must support the claim beside it. A name that a search doesn't find, or a claim with no reference, shows the edit is incomplete.
