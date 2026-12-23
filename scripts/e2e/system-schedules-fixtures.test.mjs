import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { projectFromEvidence, seedRunscript } from './system-schedules-fixtures.mjs';

let root = '';
let evidence = '';

beforeEach(() => {
  mkdirSync('temp', { recursive: true });
  root = mkdtempSync(path.resolve('temp/system-schedules-project.fixture-'));
  evidence = path.join(root, 'evidence');
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

it('resolves the owned project and seeds a runscript in it', () => {
  expect(projectFromEvidence(evidence)).toBe(root);
  const script = seedRunscript(evidence, 'probe-run', 'printf fixture-output\n');
  expect(script).toBe(path.join(root, '.janissary', 'scripts', 'probe-run.rs'));
  expect(readFileSync(script, 'utf8')).toBe('printf fixture-output\n');
});

it('rejects an evidence directory outside an owned project', () => {
  expect(() => projectFromEvidence(path.join(root, 'other'))).toThrow(/require temp/);
});

it('rejects a runscript name that escapes the scripts directory', () => {
  expect(() => seedRunscript(evidence, '../outside', 'unsafe')).toThrow(/invalid runscript name/);
});
