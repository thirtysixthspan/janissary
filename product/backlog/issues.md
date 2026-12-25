# issues

<!-- Accepts Problem Items and Change Items. Format: ai/guidelines/backlog.md -->

## ready

* Upgrade Playwright from 1.61.1 to 1.66.1 or later as its own change, before the demo video feature is built.
Complexity: 2/10, Risk: 4/10
Run `ai/tasks/hygiene/update-package.md "playwright"`. The declared range in `package.json`, `^1.50.0`, already allows the new version, so only `package-lock.json` needs to change, along with any code the upgrade breaks. Don't settle on 1.65, which can drop screencast frames. Then check what drives a browser: the `browser` command, the attached browser behind `-b` tabs in `src/browser/`, `scripts/e2e/`, and the screenshot capture in `scripts/docs-screenshots/`. Run `npm run test:browser` on a host with the matching Chromium, because the ordinary test run leaves those tests out.
The plan in `demo-videos-from-prose-script.md` depends on this. Playwright 1.64 added styling for `page.screencast.showActions`, which lets a recording hide the action label, and it keeps the pointer visible between actions. The installed 1.61.1 always draws a large label over the app's toolbar.
Versions 1.64 and 1.66 carry small breaking changes, including to `waitForFunction`, which the screenshot capture uses. Each installation needs the new package, its matching Chromium from `npm run playwright:install-chromium` and a restart. Until then `-b` tabs keep the old browser, or fail to start one if the matching Chromium is missing. Version 1.66.1 was about a week old when this was written.


## deferred

## declined
