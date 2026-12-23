import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const WORKFLOW_FILE = path.resolve('.github/workflows/ci.yml');
const PACKAGE_FILE = path.resolve('package.json');

function jobBlocks() {
  const text = readFileSync(WORKFLOW_FILE, 'utf8');
  const jobsSection = text.slice(text.indexOf('\njobs:\n'));
  const blocks = new Map();
  let current;
  for (const line of jobsSection.split('\n')) {
    const key = /^ {2}([\w-]+):\s*$/.exec(line);
    if (key) {
      current = key[1];
      blocks.set(current, []);
    } else if (current) {
      blocks.get(current).push(line.trim());
    }
  }
  return blocks;
}

function rootScripts() {
  return JSON.parse(readFileSync(PACKAGE_FILE, 'utf8')).scripts;
}

describe('pull request CI workflow', () => {
  it.each([
    ['typescript', 'npm run typecheck'],
    ['lint', 'npm run lint'],
    ['tests', 'npm run test'],
    ['build', 'npm run build'],
  ])('has a %s job that installs dependencies and runs %s', (job, command) => {
    const steps = jobBlocks().get(job);
    expect(steps).toBeDefined();
    const install = steps.indexOf('- run: npm ci');
    const run = steps.indexOf(`- run: ${command}`);
    expect(install).toBeGreaterThanOrEqual(0);
    expect(run).toBeGreaterThan(install);
  });

  it('has an agent-lint job that installs its dependencies and runs lint:agents in order', () => {
    const steps = jobBlocks().get('agent-lint');
    expect(steps).toBeDefined();
    const ordered = [
      'node-version: 24',
      'cache: npm',
      'cache-dependency-path: agent-lint/package-lock.json',
      '- run: npm ci --prefix agent-lint',
      '- run: npm run lint:agents',
    ];
    let previous = -1;
    for (const line of ordered) {
      const index = steps.indexOf(line);
      expect(index, `position of "${line}"`).toBeGreaterThan(previous);
      previous = index;
    }
    const forbidden = [
      /--prefix\s+agent-lint\s+(?:run\s+)?(?:test|typecheck|lint)\b/,
      /--prefix\s+agent-lint\s+.*\beslint\b/,
      /\beslint\b/,
      /\bagent-lint\b.*\b(?:test|typecheck|lint)\b/,
      /\b(?:test|typecheck)\b.*\bagent-lint\b/,
    ];
    for (const step of steps) {
      for (const pattern of forbidden) {
        expect(pattern.test(step), `forbidden step "${step}"`).toBe(false);
      }
    }
  });

  it('pins the root build script', () => {
    expect(rootScripts()['build']).toBe('tsc && npm run build:web');
  });

  it('keeps agent-lint out of the root build, lint, test, check and check:full scripts', () => {
    const scripts = rootScripts();
    for (const name of ['build', 'lint', 'test', 'check', 'check:full']) {
      expect(scripts[name], `root script "${name}"`).not.toContain('agent-lint');
      expect(scripts[name], `root script "${name}"`).not.toContain('lint:agents');
    }
  });
});
