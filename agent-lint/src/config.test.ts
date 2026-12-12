import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.js';
import type { Rule } from './rule.js';

describe('loadConfig', () => {
  let dir: string;
  let checkCalls: number;
  let registry: Record<string, Rule>;
  const at = (...parts: string[]) => path.join(dir, ...parts);
  const configPath = () => at('agent-lint.config.json');

  const loadWritten = () => loadConfig(configPath(), registry);
  const loadObject = (value: unknown) => {
    writeFileSync(configPath(), JSON.stringify(value));
    return loadWritten();
  };
  const writeRaw = (text: string) => {
    writeFileSync(configPath(), text);
  };

  const expectConfigError = (run: () => unknown, message: string) => {
    let error: unknown;
    try {
      run();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ConfigError);
    expect(error instanceof Error ? error.message : '').toBe(message);
  };

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-config-'));
    checkCalls = 0;
    registry = {
      'stub-rule': {
        id: 'stub-rule',
        explanation: 'Stub rule explanation.',
        check: () => {
          checkCalls += 1;
        },
      },
    };
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('reports a missing config file with its path as supplied and ENOENT', () => {
    const missing = at('missing.json');
    expectConfigError(
      () => loadConfig(missing, registry),
      `cannot read config file "${missing}": ENOENT`,
    );
  });

  it('reports invalid JSON', () => {
    writeRaw('{ not json');
    expectConfigError(() => loadWritten(), `config file "${configPath()}" is not valid JSON`);
  });

  it('reports a top-level JSON array as not an object', () => {
    writeRaw('[]');
    expectConfigError(() => loadWritten(), `config file "${configPath()}" must contain a JSON object`);
  });

  it('reports files missing', () => {
    expectConfigError(() => loadObject({ rules: {} }), 'files must be a non-empty list of strings');
  });

  it('reports files empty', () => {
    expectConfigError(() => loadObject({ files: [], rules: {} }), 'files must be a non-empty list of strings');
  });

  it('reports files not a list', () => {
    expectConfigError(() => loadObject({ files: 'a.md', rules: {} }), 'files must be a non-empty list of strings');
  });

  it('reports a non-string files element', () => {
    expectConfigError(() => loadObject({ files: [42], rules: {} }), 'files must be a non-empty list of strings');
  });

  it('reports ignores not a list', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], ignores: 'b.md', rules: {} }),
      'ignores must be a list of strings',
    );
  });

  it('reports a non-string ignores element', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], ignores: [42], rules: {} }),
      'ignores must be a list of strings',
    );
  });

  it('validates absent ignores to an empty list', () => {
    const loaded = loadObject({ files: ['a.md'], rules: {} });
    expect(loaded.config.ignores).toEqual([]);
  });

  it('reports rules missing', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'] }),
      'rules must be an object mapping rule ids to severities',
    );
  });

  it('reports rules as an array', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: [] }),
      'rules must be an object mapping rule ids to severities',
    );
  });

  it('accepts an empty rules object', () => {
    const loaded = loadObject({ files: ['a.md'], rules: {} });
    expect(loaded.config.rules).toEqual({});
  });

  it('reports an unknown rule id', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { nope: 'error' } }),
      'unknown rule id "nope"',
    );
  });

  it('reports "toString" as unknown against a registry without it', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { toString: 'error' } }),
      'unknown rule id "toString"',
    );
  });

  it('reports a bad severity string rendered as JSON', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { 'stub-rule': 'nope' } }),
      'invalid severity for rule "stub-rule": "nope"',
    );
  });

  it('reports a numeric severity rendered as JSON', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { 'stub-rule': 42 } }),
      'invalid severity for rule "stub-rule": 42',
    );
  });

  it.each(['error', 'warn', 'off'] as const)('returns stub-rule at %s unchanged and never calls check', (severity) => {
    const loaded = loadObject({ files: ['a.md'], rules: { 'stub-rule': { severity } } });
    expect(loaded.config.rules).toEqual({ 'stub-rule': { severity, options: {} } });
    expect(checkCalls).toBe(0);
  });

  it.each(['error', 'warn', 'off'] as const)('rejects a bare %s severity for a rule without options', (severity) => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { 'stub-rule': severity } }),
      'rule "stub-rule" must be configured as an object with a "severity" key, not a bare severity',
    );
  });

  it('returns the validated config with the absolute config directory', () => {
    const loaded = loadObject({ files: ['a.md'], ignores: ['b.md'], rules: { 'stub-rule': { severity: 'warn' } } });
    expect(loaded).toEqual({
      config: { files: ['a.md'], ignores: ['b.md'], rules: { 'stub-rule': { severity: 'warn', options: {} } } },
      configDir: dir,
    });
    expect(path.isAbsolute(loaded.configDir)).toBe(true);
    expect(checkCalls).toBe(0);
  });

  it('ignores an unrelated extra top-level key', () => {
    const loaded = loadObject({ files: ['a.md'], rules: { 'stub-rule': { severity: 'off' } }, extra: true });
    expect(loaded.config).toEqual({
      files: ['a.md'],
      ignores: [],
      rules: { 'stub-rule': { severity: 'off', options: {} } },
    });
  });

  it('fails on files before rules', () => {
    expectConfigError(() => loadObject({ rules: { nope: 'error' } }), 'files must be a non-empty list of strings');
  });

  it('fails on ignores before rules', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], ignores: 'b.md', rules: { nope: 'error' } }),
      'ignores must be a list of strings',
    );
  });

  it('checks the unknown id before the severity for the same entry', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { nope: 'bogus' } }),
      'unknown rule id "nope"',
    );
  });

  it('loads an object entry with only severity like the string form', () => {
    const loaded = loadObject({ files: ['a.md'], rules: { 'stub-rule': { severity: 'warn' } } });
    expect(loaded.config.rules).toEqual({ 'stub-rule': { severity: 'warn', options: {} } });
  });

  it('reports a missing severity in an object entry as an invalid severity', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { 'stub-rule': {} } }),
      'invalid severity for rule "stub-rule": undefined',
    );
  });

  it('reports an invalid severity in an object entry as an invalid severity', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { 'stub-rule': { severity: 'nope' } } }),
      'invalid severity for rule "stub-rule": "nope"',
    );
  });

  it('reports an option for a rule without an options hook as unknown', () => {
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { 'stub-rule': { severity: 'warn', bogus: 1 } } }),
      'invalid option for rule "stub-rule": unknown option "bogus"',
    );
  });

  it('preserves options accepted by the rule hook and wraps its error detail', () => {
    registry = {
      'stub-rule': {
        id: 'stub-rule',
        explanation: 'Stub rule explanation.',
        check: () => {},
        validateOptions: (options) =>
          Object.hasOwn(options, 'allowed') ? undefined : 'allowed is required',
      },
    };
    const loaded = loadObject({ files: ['a.md'], rules: { 'stub-rule': { severity: 'warn', allowed: true } } });
    expect(loaded.config.rules).toEqual({ 'stub-rule': { severity: 'warn', options: { allowed: true } } });
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { 'stub-rule': { severity: 'warn', other: 1 } } }),
      'invalid option for rule "stub-rule": allowed is required',
    );
  });

  it.each(['error', 'warn', 'off'] as const)(
    'rejects a bare %s severity for a rule that accepts options',
    (severity) => {
      registry = {
        'stub-rule': {
          id: 'stub-rule',
          explanation: 'Stub rule explanation.',
          check: () => {},
          validateOptions: () => undefined,
        },
      };
      expectConfigError(
        () => loadObject({ files: ['a.md'], rules: { 'stub-rule': severity } }),
        'rule "stub-rule" must be configured as an object with a "severity" key, not a bare severity',
      );
    },
  );

  it('reports an invalid bare severity for a rule that accepts options as an invalid severity', () => {
    registry = {
      'stub-rule': {
        id: 'stub-rule',
        explanation: 'Stub rule explanation.',
        check: () => {},
        validateOptions: () => undefined,
      },
    };
    expectConfigError(
      () => loadObject({ files: ['a.md'], rules: { 'stub-rule': 'nope' } }),
      'invalid severity for rule "stub-rule": "nope"',
    );
  });

  it('loads an object entry with only severity for a rule that accepts options', () => {
    registry = {
      'stub-rule': {
        id: 'stub-rule',
        explanation: 'Stub rule explanation.',
        check: () => {},
        validateOptions: () => undefined,
      },
    };
    const loaded = loadObject({ files: ['a.md'], rules: { 'stub-rule': { severity: 'warn' } } });
    expect(loaded.config.rules).toEqual({ 'stub-rule': { severity: 'warn', options: {} } });
  });
});
