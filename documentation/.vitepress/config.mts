import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitepress";
import { trimAndScaleSprite } from "./sprite-trim.ts";
import { commandReferenceSidebar } from "./command-reference.ts";

// Decorative agent sprites floated in the doc pages (see .vitepress/theme/custom.css). They
// live directly in each repo's agent-images/<character>/ directory as <facing>.png; copy the
// used facings into public/agents/ when the config loads, so `docs:dev` and `docs:build` both
// serve them at /agents/<name>.png without committing a second copy of the binaries
// (public/agents/ is gitignored). Each PNG is trimmed to the figure (dropping the source's
// transparent padding, so wrapped text sits close) with the pixels kept sharp;
// pages show them at this natural size.
const FACINGS = ["south", "south-east", "south-west"];
const SPRITE_SCALE = 1;

const pkg = JSON.parse(
  readFileSync(path.resolve(fileURLToPath(import.meta.url), "..", "..", "..", "package.json"), "utf-8"),
) as { version: string };

function copyAgentImages() {
  const docsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const source = path.resolve(docsRoot, "..", "agent-images");
  if (!existsSync(source)) return;
  const target = path.join(docsRoot, "public", "agents");
  mkdirSync(target, { recursive: true });
  for (const character of readdirSync(source)) {
    const characterDir = path.join(source, character);
    if (!statSync(characterDir).isDirectory()) continue;
    for (const facing of FACINGS) {
      const rotation = path.join(characterDir, `${facing}.png`);
      if (!existsSync(rotation)) continue;
      const sprite = trimAndScaleSprite(readFileSync(rotation), SPRITE_SCALE);
      writeFileSync(path.join(target, `${character}-${facing}.png`), sprite);
    }
  }
}

copyAgentImages();

export default defineConfig({
  base: "/janissary/",
  title: "Janissary",
  description:
    "Documentation for Janissary, a tab-based terminal shell for working with AI agents — user guide and developer/contributor docs",
  srcDir: ".",
  themeConfig: {
    siteTitle: `Janissary (${pkg.version})`,
    nav: [
      { text: "User Docs", link: "/user-documentation/getting-started/application" },
      { text: "Developer Docs", link: "/developer-documentation/" },
    ],
    sidebar: {
      "/user-documentation/": [
        {
          text: "Getting Started",
          items: [
            { text: "What is Janissary?", link: "/user-documentation/getting-started/application" },
            { text: "Design principles", link: "/user-documentation/getting-started/design-principles" },
            { text: "Why the name \"Janissary\"?", link: "/user-documentation/getting-started/why-the-name" },
            { text: "Installing", link: "/user-documentation/getting-started/install" },
            { text: "Starting the app", link: "/user-documentation/getting-started/startup" },
            { text: "App configuration", link: "/user-documentation/getting-started/configuration" },
            { text: "Tabs", link: "/user-documentation/getting-started/tabs" },
            { text: "Text Editor", link: "/user-documentation/getting-started/text-editor" },
            { text: "Keyboard shortcuts", link: "/user-documentation/getting-started/keyboard" },
            { text: "Right-click menus", link: "/user-documentation/getting-started/context-menus" },
            { text: "Activity log", link: "/user-documentation/getting-started/activity-log" },
            { text: "Sleep and resume", link: "/user-documentation/getting-started/sleep-and-resume" },
            { text: "License", link: "/user-documentation/getting-started/license" },
          ],
        },
        {
          text: "Command Bar",
          items: [
            { text: "Application commands", link: "/user-documentation/command-bar/commands" },
            { text: "Bundled plugins", link: "/user-documentation/command-bar/plugins" },
            { text: "Tab completion", link: "/user-documentation/command-bar/tab-completion" },
            { text: "Shell commands", link: "/user-documentation/command-bar/shell" },
            { text: "Browser automation", link: "/user-documentation/command-bar/browser" },
            { text: "Play a file", link: "/user-documentation/command-bar/play" },
            { text: "Databases", link: "/user-documentation/command-bar/database" },
            { text: "Connections", link: "/user-documentation/command-bar/connections" },
            { text: "Command history", link: "/user-documentation/command-bar/history" },
            { text: "Clipboard history", link: "/user-documentation/command-bar/clipboard" },
            { text: "Searching a transcript", link: "/user-documentation/command-bar/transcript-search" },
            { text: "Searching the project", link: "/user-documentation/command-bar/project-search" },
            { text: "Command queue", link: "/user-documentation/command-bar/queue" },
            { text: "Send input to a tab", link: "/user-documentation/command-bar/send" },
            { text: "Task picker", link: "/user-documentation/command-bar/tasks" },
            { text: "Checking your changes", link: "/user-documentation/command-bar/checking-your-changes" },
            { text: "Tab navigator", link: "/user-documentation/command-bar/tab-navigator" },
            { text: "Quick open", link: "/user-documentation/command-bar/quick-open" },
          ],
        },
        commandReferenceSidebar(),
        {
          text: "Tab Types",
          items: [
            { text: "Opening files and pages", link: "/user-documentation/tab-types/opening-files" },
            { text: "Image viewer", link: "/user-documentation/tab-types/image-viewer" },
            { text: "Video player", link: "/user-documentation/tab-types/video-player" },
            { text: "Audio player", link: "/user-documentation/tab-types/audio-player" },
            { text: "Recording player", link: "/user-documentation/tab-types/recording-player" },
            { text: "Markdown preview", link: "/user-documentation/tab-types/markdown-preview" },
            { text: "PDF viewer", link: "/user-documentation/tab-types/pdf-viewer" },
            { text: "Embedded web pages", link: "/user-documentation/tab-types/web-pages" },
            { text: "Editor", link: "/user-documentation/tab-types/editor" },
            { text: "Asking a persona for a change", link: "/user-documentation/tab-types/editor-persona-query" },
            { text: "Git-synced files", link: "/user-documentation/tab-types/editor-git-sync" },
            { text: "File navigator", link: "/user-documentation/tab-types/file-navigator" },
            { text: "Diff", link: "/user-documentation/tab-types/diff" },
            { text: "Notifications", link: "/user-documentation/tab-types/notifications" },
            { text: "Conversations", link: "/user-documentation/tab-types/conversations" },
            { text: "Models", link: "/user-documentation/tab-types/models" },
            { text: "Roles", link: "/user-documentation/tab-types/roles" },
            { text: "Commands", link: "/user-documentation/tab-types/commands" },
            { text: "Launcher", link: "/user-documentation/tab-types/launcher" },
            { text: "Diff tab", link: "/user-documentation/tab-types/diff-tab" },
            { text: "Sessions", link: "/user-documentation/tab-types/sessions" },
            { text: "Hosts", link: "/user-documentation/tab-types/hosts" },
            { text: "SQL database browser", link: "/user-documentation/tab-types/sql-browser" },
            { text: "Scripts", link: "/user-documentation/tab-types/scripts" },
          ],
        },
        {
          text: "Advanced Agents",
          items: [
            { text: "Harness tabs", link: "/user-documentation/advanced-agents/harness" },
            { text: "Workspacing", link: "/user-documentation/advanced-agents/workspacing" },
            { text: "Workspaced tabs", link: "/user-documentation/advanced-agents/workspaced-agent" },
            { text: "Remote shells and harnesses", link: "/user-documentation/advanced-agents/remote-agents" },
            { text: "Tokens for agents", link: "/user-documentation/advanced-agents/tokens" },
            { text: "ACP agents", link: "/user-documentation/advanced-agents/acp-agent" },
            { text: "Autonomous task execution", link: "/user-documentation/advanced-agents/agent-command" },
            { text: "Markdown rendering", link: "/user-documentation/advanced-agents/markdown-rendering" },
            { text: "Agent questions", link: "/user-documentation/advanced-agents/agent-questions" },
            { text: "MCP server", link: "/user-documentation/advanced-agents/mcp-server" },
            { text: "Agent memory", link: "/user-documentation/advanced-agents/agent-memory" },
          ],
        },
        {
          text: "Automation",
          items: [
            { text: "Scheduling", link: "/user-documentation/automation/scheduling" },
            { text: "Monitoring with personas", link: "/user-documentation/automation/monitoring" },
            { text: "Profiles", link: "/user-documentation/automation/profiles" },
          ],
        },
        {
          text: "Workflows",
          items: [
            { text: "Product development workflow", link: "/user-documentation/workflows/product-development" },
            { text: "Creating a new project", link: "/user-documentation/workflows/creating-a-new-project" },
            { text: "Review a pull request", link: "/user-documentation/workflows/pull-request-review" },
            { text: "Test a pull request", link: "/user-documentation/workflows/testing-a-pull-request" },
            { text: "Update a pull request", link: "/user-documentation/workflows/updating-a-pull-request" },
          ],
        },
        {
          text: "In-depth documentation",
          items: [
            { text: "Tabs in depth", link: "/user-documentation/in-depth/tabs" },
          ],
        },
      ],
      "/developer-documentation/": [
        {
          text: "Developer Docs",
          items: [
            { text: "Overview", link: "/developer-documentation/" },
            { text: "Contributing", link: "/developer-documentation/contributing" },
            { text: "Tab plugins", link: "/developer-documentation/tab-plugins" },
            { text: "Editor plugins", link: "/developer-documentation/editor-plugins" },
            { text: "Overlay plugins", link: "/developer-documentation/overlay-plugins" },
            { text: "Web search providers", link: "/developer-documentation/web-search-providers" },
            { text: "Documentation", link: "/developer-documentation/documentation" },
            { text: "Release process", link: "/developer-documentation/release-process" },
            { text: "Testing", link: "/developer-documentation/testing" },
            { text: "Checking changes", link: "/developer-documentation/checking-changes" },
            { text: "Code coverage", link: "/developer-documentation/code-coverage" },
            { text: "Code quality", link: "/developer-documentation/code-quality" },
            { text: "Code duplication", link: "/developer-documentation/code-duplication" },
            { text: "Dead code", link: "/developer-documentation/dead-code" },
            { text: "Security checks", link: "/developer-documentation/security-checks" },
            { text: "Linting", link: "/developer-documentation/linting" },
            { text: "Commit conventions", link: "/developer-documentation/commit-conventions" },
            { text: "Workspace sandbox", link: "/developer-documentation/workspace-sandbox" },
          ],
        },
      ],
    },
    socialLinks: [
      { icon: "github", link: "https://github.com/thirtysixthspan/janissary" },
    ],
  },
});
