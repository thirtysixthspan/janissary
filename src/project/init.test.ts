import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { scaffoldProject } from './init.js';
import { BUNDLED_MODEL_CATALOG, readCatalog } from '../models/catalog-file.js';
import { DEFAULT_LAUNCHER_COMMANDS } from '../plugins/launcher/commands-file.js';

let projectDir: string;

beforeEach(() => {
  const scratchDirectory = path.join(process.cwd(), 'temp');
  mkdirSync(scratchDirectory, { recursive: true });
  projectDir = mkdtempSync(path.join(scratchDirectory, 'project-init-test-'));
});

describe('scaffoldProject', () => {
  it('creates the full ai/ and product/ directory tree', () => {
    const created = scaffoldProject(projectDir);
    for (const dir of created) {
      expect(existsSync(path.join(projectDir, dir))).toBe(true);
    }
  });

  it('drops a .gitkeep in each created (empty) directory, except product/backlog', () => {
    const created = scaffoldProject(projectDir);
    for (const dir of created) {
      const expected = dir === 'product/backlog' ? false : true;
      expect(existsSync(path.join(projectDir, dir, '.gitkeep'))).toBe(expected);
    }
  });

  it('seeds product/backlog with the standard backlog files, empty sections', () => {
    scaffoldProject(projectDir);
    for (const name of ['bugs', 'chores', 'documentation', 'features', 'issues', 'technical-debt']) {
      const content = readFileSync(path.join(projectDir, 'product/backlog', `${name}.md`), 'utf8');
      expect(content).toContain(`# ${name}`);
      expect(content).toContain('## ready');
      expect(content).toContain('## development');
      expect(content).toContain('## deferred');
      expect(content).toContain('## declined');
    }
  });

  it('installs the standard Codex and Claude configurations', () => {
    scaffoldProject(projectDir);
    for (const relativePath of ['.codex/config.toml', '.codex/rules/default.rules', '.claude/settings.json']) {
      expect(readFileSync(path.join(projectDir, relativePath), 'utf8'))
        .toBe(readFileSync(path.join(import.meta.dirname, '../..', relativePath), 'utf8'));
    }
  });

  it.each([
    ['new', []],
    ['existing', ['{"env":{"CLAUDE_CODE_ENABLE_AWAY_SUMMARY":"1"}}']],
  ])('disables Claude Code session recaps in a %s project', (_state, existing) => {
    const settingsPath = path.join(projectDir, '.claude', 'settings.json');
    for (const text of existing) {
      mkdirSync(path.dirname(settingsPath), { recursive: true });
      writeFileSync(settingsPath, text);
    }

    scaffoldProject(projectDir);

    const settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
    expect(settings.env?.CLAUDE_CODE_ENABLE_AWAY_SUMMARY).toBe('0');
  });

  it('installs a Codex configuration that keeps the GitHub token visible to codex', () => {
    scaffoldProject(projectDir);
    const config = readFileSync(path.join(projectDir, '.codex/config.toml'), 'utf8');
    expect(config).toContain('[shell_environment_policy.filters]');
    expect(config).toContain('GH_TOKEN = "include"');
    expect(config).toContain('GITHUB_TOKEN = "include"');
  });

  it.each([
    ['new', []],
    ['existing', ['[shell_environment_policy.filters]\nPATH = "include"\n']],
  ])('includes spawn paths, the zsh temp prefix, shared memory, and tab labels in %s Codex shell configuration', (_state, existing) => {
    const configPath = path.join(projectDir, '.codex', 'config.toml');
    for (const text of existing) {
      mkdirSync(path.dirname(configPath), { recursive: true });
      writeFileSync(configPath, text);
    }

    scaffoldProject(projectDir);

    const config = readFileSync(configPath, 'utf8');
    const filters = config.split('[shell_environment_policy.filters]', 2)[1].split('[features]', 1)[0];
    const filterLines = filters.split('\n');
    for (const variable of ['TMPPREFIX', 'janissary', 'root', 'workspace', 'JANISSARY_MEMORY', 'JANISSARY_TAB', 'JANISSARY_HARNESS', 'JANISSARY_MODEL', 'JANISSARY_EFFORT', 'JANISSARY_DEMOS_REPOSITORY']) {
      expect(filterLines).toContain(`${variable} = "include"`);
    }
  });

  it('installs Codex permission defaults without the ignored sandbox_permissions setting', () => {
    scaffoldProject(projectDir);

    const config = readFileSync(path.join(projectDir, '.codex/config.toml'), 'utf8');
    expect(config).toContain('approval_policy = "on-request"');
    expect(config).toContain('sandbox_mode = "danger-full-access"');
    expect(config).not.toContain('sandbox_permissions');
  });

  it('removes the ignored sandbox_permissions setting when refreshing Codex configuration', () => {
    const configPath = path.join(projectDir, '.codex/config.toml');
    mkdirSync(path.dirname(configPath), { recursive: true });
    writeFileSync(configPath, 'sandbox_permissions = []\n');

    scaffoldProject(projectDir);

    const config = readFileSync(configPath, 'utf8');
    expect(config).toContain('approval_policy = "on-request"');
    expect(config).toContain('sandbox_mode = "danger-full-access"');
    expect(config).not.toContain('sandbox_permissions');
  });

  it('refreshes standard configuration while preserving custom files', () => {
    const codexRules = path.join(projectDir, '.codex', 'rules');
    mkdirSync(codexRules, { recursive: true });
    mkdirSync(path.join(projectDir, '.claude'), { recursive: true });
    writeFileSync(path.join(projectDir, '.codex', 'config.toml'), 'custom config\n');
    writeFileSync(path.join(codexRules, 'custom.rules'), 'custom rules\n');
    writeFileSync(path.join(projectDir, '.claude', 'settings.json'), '{"custom":true}\n');

    scaffoldProject(projectDir);

    expect(readFileSync(path.join(projectDir, '.codex', 'config.toml'), 'utf8'))
      .toBe(readFileSync(path.join(import.meta.dirname, '../..', '.codex/config.toml'), 'utf8'));
    expect(readFileSync(path.join(codexRules, 'custom.rules'), 'utf8')).toBe('custom rules\n');
    expect(existsSync(path.join(codexRules, 'default.rules'))).toBe(true);
    expect(readFileSync(path.join(projectDir, '.claude', 'settings.json'), 'utf8'))
      .toBe(readFileSync(path.join(import.meta.dirname, '../..', '.claude/settings.json'), 'utf8'));
  });

  it('is idempotent: running twice does not throw', () => {
    scaffoldProject(projectDir);
    expect(() => scaffoldProject(projectDir)).not.toThrow();
  });

  it('is idempotent: running twice does not overwrite existing backlog file content', () => {
    scaffoldProject(projectDir);
    const issuesPath = path.join(projectDir, 'product/backlog/issues.md');
    writeFileSync(issuesPath, '# issues\n\n## ready\n\n* custom item\n');
    scaffoldProject(projectDir);
    expect(readFileSync(issuesPath, 'utf8')).toContain('custom item');
  });

  it('seeds launcher defaults once and preserves a launcher file on later init', () => {
    const launcherPath = path.join(projectDir, '.janissary', 'launcher.json');
    scaffoldProject(projectDir);

    expect(JSON.parse(readFileSync(launcherPath, 'utf8'))).toEqual(
      DEFAULT_LAUNCHER_COMMANDS.map(({ icon, label, command }) => ({ icon, label, command })),
    );

    const customContent = '[{"icon":"faWandMagicSparkles","label":"Custom","command":"help"}]\n';
    writeFileSync(launcherPath, customContent);
    scaffoldProject(projectDir);

    expect(readFileSync(launcherPath, 'utf8')).toBe(customContent);
  });

  it('installs the bundled model catalog as the project catalog', () => {
    scaffoldProject(projectDir);

    const read = readCatalog(projectDir);
    expect(read.fromOverride).toBe(true);
    expect(read.catalog).toEqual(BUNDLED_MODEL_CATALOG);
  });

  it('leaves an existing model catalog file unchanged, even an invalid one', () => {
    const catalogPath = path.join(projectDir, '.janissary', 'known-models.json');
    mkdirSync(path.dirname(catalogPath), { recursive: true });
    writeFileSync(catalogPath, '{"claude": [half an edit\n');

    scaffoldProject(projectDir);

    expect(readFileSync(catalogPath, 'utf8')).toBe('{"claude": [half an edit\n');
  });

  it('installs a .gitignore once and leaves it unchanged on later init', () => {
    const gitignorePath = path.join(projectDir, '.gitignore');
    scaffoldProject(projectDir);

    const installed = readFileSync(gitignorePath, 'utf8');
    expect(installed.split('\n')).toContain('.janissary/*');

    scaffoldProject(projectDir);
    expect(readFileSync(gitignorePath, 'utf8')).toBe(installed);
  });

  afterEach(() => {
    rmSync(projectDir, { recursive: true, force: true });
  });
});
