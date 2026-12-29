# Keep the documentation dev server working when captions can't be downloaded

**Complexity: 2/10** — ~9 added lines, 1 file, 5 requirements, 4 scenarios (p=4.23)

## Goal

The site theme imports the video component, which imports the captions loader. When GitHub is unreachable the loader rejects, so the theme fails and `npm run docs:dev` can't show any page. Let the dev server carry on without captions, with a warning that says why, so a contributor who is offline can still preview an unrelated page. The docs build must keep failing.

## Requirements

1. When a video's captions can't be downloaded, the dev server still shows every page. From the entry: "The local documentation server can't show any page when GitHub is unreachable".
2. The dev server prints a warning that names the video, the address and the reason. From the task's instructions: "with a visible warning and no captions".
3. In that case the video has no captions, and the other listed videos keep theirs. From the task's instructions: "with a visible warning and no captions".
4. When a captions file holds no captions, the dev server does the same. From the task's instructions: "can't be fetched or are empty".
5. The docs build still fails in both cases, with the same error as before. From the task's instructions: "requirement 26 of the plan stays".

## Design decisions

- Decide in the `load` function of `documentation/.vitepress/captions.data.ts`, for each video. `fetchCaptions` keeps rejecting, so its retries and its error stay in one place, and the warning prints that error's message.
- Recognize the dev server by `NODE_ENV` being `development`. The data loader gets no command from VitePress, and the build always sets `production` first. Any other value fails as the build does, so an unexpected environment can't publish a site without captions. See assumptions 1 and 2.
- Give the video an empty caption list rather than no entry, so the component and playback module need no change. See assumption 3.

## Preserved behavior

1. A failed download still ends in an error naming the video, address and reason after three tries. It must never be swallowed inside `fetchCaptions`. Test: "gives up after three attempts on %s" in `scripts/docs-video-captions.test.mjs`.
2. A file without captions is still an error. It must never read as an empty list. Test: "names the video and address when the file has no captions" in `scripts/docs-video-captions.test.mjs`.

## Assumptions

1. The build sets the environment before it loads anything: `build$1` in `node_modules/vitepress/dist/node/chunk-BYTgXTwz.js:24547`, `process.env.NODE_ENV = "production"`.
2. The dev server defaults to `development`: `node_modules/vite/dist/node/chunks/node.js:37571`, `if (!isNodeEnvSet) process.env.NODE_ENV = defaultNodeEnv`.
3. An empty list gives a blank caption line: `documentation/.vitepress/video-player.ts:99`, `findCue(cues, player!.getCurrentTime())?.text ?? ""`.

## Existing functionality

1. The error to print: `documentation/.vitepress/captions.ts:48`, `export async function fetchCaptions`.
2. The loader to change: `documentation/.vitepress/captions.data.ts:8`, `async load()`.

## Implementation steps

1. In `captions.data.ts`, catch a failed `fetchCaptions` for each video. Rethrow it unless `NODE_ENV` is `development`. Otherwise print the message as a warning and use an empty list. Add the tests below to `scripts/docs-video-captions.test.mjs`. Run `$janissary/scripts/run.mjs check-diff`.
2. Describe the dev server's behavior in the Captions section of `product/specs/docs-videos.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `scripts/docs-video-captions.test.mjs`, running the real loader with a fake `fetch`, a fake clock and a set `NODE_ENV`:

- In development, a failed download gives that video an empty list and one warning with the video, address and reason, while a second listed video keeps its captions (1, 2, 3).
- In development, a file without captions gives an empty list and the warning (4).
- In production, a failed download and a file without captions each reject with the full error and print no warning (5).

## Out of scope

- The other entries in `product/backlog/pull-request.md`.
- Trying the download again while the dev server runs. Restarting it does that.
- `documentation/developer-documentation/documentation.md`. What it says about the docs build is still true.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run docs:build`, because the diff check doesn't lint or typecheck `documentation/.vitepress/`. Then temporarily point the address in `captions.ts` at an unreachable host. `npm run docs:dev` must show the landing page and a documentation page and print the warning. A blank page or an error overlay is a failure. `npm run docs:build` must exit with an error naming the video, address and reason. Restore the address afterwards.
