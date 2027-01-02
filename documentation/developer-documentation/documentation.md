# Documentation

This site is a [VitePress](https://vitepress.dev) site (content conventions in `ai/guidelines/user-documentation.md` for the User Docs section, `ai/guidelines/developer-documentation.md` for this section):

```bash
npm run docs:dev       # local dev server with live reload
npm run docs:build     # static build → documentation/.vitepress/dist/
npm run docs:preview   # serve the built site locally
```

## Screenshots

The screenshots on the User Docs pages are generated, not hand-taken: a manifest (`scripts/docs-screenshots/manifest.mjs`) drives the real app against fixture data with Playwright and writes PNGs to `documentation/public/screenshots/`:

```bash
npm run build:web                      # captures show the built web UI — build it first
npm run playwright:install-chromium    # one-time, if Chromium isn't installed yet
./scripts/run.mjs docs-screenshots     # regenerate every shot (or pass specific shot names)
```

A run starts one janissary against a scratch copy of the fixtures and drives every shot through a single browser page, putting the app and the working directory back into their launch state between shots. Both are torn down when the last shot is captured.

The run drives whichever browser it can reach. On a host that is a Chromium it launches itself, which is what `playwright:install-chromium` provides. Inside a sandboxed workspace it is the browser janissary attached to the tab, named by `JANISSARY_BROWSER_WS_ENDPOINT` and `JANISSARY_PLAYWRIGHT` — a tab launched without `-b` has neither, and there capture still fails on the missing Chromium, because the sandbox denies reading Playwright's browser cache.

When a UI change alters what a screenshot shows, regenerate and commit the PNGs in the same PR — same rule as any other doc change. Shots that need a harness binary (e.g. `claude`) are skipped with a warning when it isn't on `PATH`.

## Videos

Demo videos play from YouTube, so no video file lives in this repository. `documentation/.vitepress/videos.ts` lists every video the site can show. Put a listed video on any page by name:

```md
<DocVideo name="work-an-issue" />
```

To add a video:

1. Upload it to YouTube with embedding allowed.
2. Commit its captions to the `janissary-demos` repository as `<name>/captions.vtt`.
3. Save a still image at 16:10 to `documentation/public/videos/<name>.jpg`. In Janissary, run `video snapshot <video path> at <time> <destination path>`. Elsewhere, `ffmpeg` can write the same frame.
4. Add an entry to `videos.ts` under the same name, with the title, YouTube ID, still image path and the full `janissary-demos` commit SHA.
5. For a feature video, put it on the feature's page and add a section to the landing page, `documentation/index.md`. "Landing page section" in `ai/guidelines/documenting-a-feature.md` has the block to copy and says how to write the text.

To publish a new take, change the YouTube ID, the commit and the still image together. If they don't match, the captions drift from the narration. The new take goes live with the next release's docs deploy.

The docs build downloads the captions from GitHub, so it needs a network connection. It fails on an unknown video name or missing captions. Pull request checks don't build the docs, so run `npm run docs:build` yourself before merging a change to the list.
