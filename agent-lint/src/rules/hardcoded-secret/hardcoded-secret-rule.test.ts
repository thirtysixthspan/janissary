import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ruleRegistry } from '../../rule-registry.js';
import type { LintFile } from '../../rule.js';
import { runCli } from '../../run-cli.js';
import type { CliIo } from '../../run-cli.js';
import { hardcodedSecret } from './hardcoded-secret-rule.js';

const configDir = path.resolve(import.meta.dirname, '..', '..', '..');
const explanation = 'Instruction files must not contain API keys, tokens, or private keys.';
const message = 'Possible secret found';

interface Violation {
  ruleId: string;
  explanation: string;
  file: string;
  line: number;
  column: number;
  severity: string;
  message: string;
}

function runRuleDirectly(text: string) {
  const reports: { line: number; column: number; message: string }[] = [];
  const file: LintFile = {
    path: 'main.md',
    absolutePath: path.join(configDir, 'main.md'),
    text,
    configDir,
  };
  hardcodedSecret.check(file, (line, column, textMessage) => {
    reports.push({ line, column, message: textMessage });
  });
  return reports;
}

function reportedOnceAtFirstCharacter(text: string): void {
  expect(runRuleDirectly(text)).toEqual([{ line: 1, column: 1, message }]);
}

describe('hardcoded-secret rule', () => {
  it('reports both AWS access key id forms at their first character', () => {
    reportedOnceAtFirstCharacter('AKIA' + 'A'.repeat(16) + '\n');
    reportedOnceAtFirstCharacter('ASIA' + 'B'.repeat(16) + '\n');
  });

  it('reports the documented AWS example key assembled from parts', () => {
    reportedOnceAtFirstCharacter('AKIA' + 'IOSFODNN7' + 'EXAMPLE' + '\n');
  });

  it('reports both Anthropic prefixes and all three OpenAI prefixes', () => {
    reportedOnceAtFirstCharacter('sk-ant-api03-' + 'A'.repeat(93) + 'AA\n');
    reportedOnceAtFirstCharacter('sk-ant-admin01-' + 'a'.repeat(93) + 'AA\n');
    reportedOnceAtFirstCharacter('sk-proj-' + 'A'.repeat(40) + '\n');
    reportedOnceAtFirstCharacter('sk-svcacct-' + 'b'.repeat(41) + '\n');
    reportedOnceAtFirstCharacter('sk-admin-' + 'C'.repeat(40) + '\n');
  });

  it('reports both GitHub token forms', () => {
    reportedOnceAtFirstCharacter('ghp_' + 'A'.repeat(36) + '\n');
    reportedOnceAtFirstCharacter('github_pat_' + 'A'.repeat(82) + '\n');
  });

  it('reports the Slack bot and user token forms', () => {
    reportedOnceAtFirstCharacter(
      'xoxb-' + '1'.repeat(10) + '-' + '2'.repeat(13) + 'abc123-\n',
    );
    reportedOnceAtFirstCharacter(
      'xoxp-' +
        '1'.repeat(10) +
        '-' +
        '2'.repeat(11) +
        '-' +
        '3'.repeat(12) +
        '-' +
        'A'.repeat(28) +
        '\n',
    );
    reportedOnceAtFirstCharacter(
      'xoxe-' +
        '4'.repeat(13) +
        '-' +
        '5'.repeat(10) +
        '-' +
        '6'.repeat(13) +
        '-' +
        'B'.repeat(34) +
        '\n',
    );
  });

  it('reports Google, npm, and Stripe keys', () => {
    reportedOnceAtFirstCharacter('AIza' + 'A'.repeat(35) + '\n');
    reportedOnceAtFirstCharacter('npm_' + 'A'.repeat(36) + '\n');
    reportedOnceAtFirstCharacter('sk_live_' + 'A'.repeat(10) + '\n');
    reportedOnceAtFirstCharacter('sk_live_' + 'a'.repeat(99) + '\n');
  });

  it('reports a bare PEM private-key header inside a fenced code block', () => {
    const header = ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ');
    expect(runRuleDirectly('```\n' + header + '\n```\n')).toEqual([
      { line: 2, column: 1, message },
    ]);
  });

  it('reports a JWT assembled from its three segments', () => {
    const token = ['eyJabc123', 'eyJdef456', 'ghi789'].join('.');
    reportedOnceAtFirstCharacter(token + '\n');
  });

  it('does not report placeholders interrupting a prefix or body', () => {
    expect(runRuleDirectly('sk-ant-<KEY>\n')).toEqual([]);
    expect(runRuleDirectly('AKIA${SUFFIX}\n')).toEqual([]);
    expect(runRuleDirectly('ghp_{{token}}\n')).toEqual([]);
  });

  it('does not report a GitHub token with a 35-character body', () => {
    expect(runRuleDirectly('ghp_' + 'A'.repeat(35) + '\n')).toEqual([]);
  });

  it('does not report a fixed-length key followed by a further body character', () => {
    expect(runRuleDirectly('AKIA' + 'A'.repeat(17) + '\n')).toEqual([]);
  });

  it('does not report a key immediately preceded by a letter', () => {
    expect(runRuleDirectly('z' + 'AKIA' + 'A'.repeat(16) + '\n')).toEqual([]);
  });

  it('reports two keys on one line in text order at ascending columns', () => {
    const stripe = 'sk_live_' + 'A'.repeat(10);
    const aws = 'AKIA' + 'B'.repeat(16);
    expect(runRuleDirectly(stripe + ' ' + aws + '\n')).toEqual([
      { line: 1, column: 1, message },
      { line: 1, column: stripe.length + 2, message },
    ]);
  });

  it('reports exactly one seven-field NDJSON line through the registry and exits 1', () => {
    const fakeKey = 'AKIA' + 'A'.repeat(16);
    const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-hardcoded-secret-'));
    try {
      writeFileSync(path.join(dir, 'main.md'), fakeKey + '\n');
      writeFileSync(
        path.join(dir, 'agent-lint.config.json'),
        JSON.stringify({ files: ['main.md'], rules: { 'hardcoded-secret': { severity: 'error' } } }),
      );
      const out: string[] = [];
      const err: string[] = [];
      const io: CliIo = {
        readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
        writeOut: (line) => out.push(line),
        writeErr: (line) => err.push(line),
      };
      const code = runCli(['--config', 'agent-lint.config.json'], dir, ruleRegistry, io);
      const expected: Violation = {
        ruleId: 'hardcoded-secret',
        explanation,
        file: 'main.md',
        line: 1,
        column: 1,
        severity: 'error',
        message,
      };
      expect(code).toBe(1);
      expect(err).toEqual([]);
      expect(out).toEqual([`${JSON.stringify(expected)}\n`]);
      const parsed = JSON.parse(out[0] ?? '') as Violation;
      expect(Object.keys(parsed)).toEqual([
        'ruleId',
        'explanation',
        'file',
        'line',
        'column',
        'severity',
        'message',
      ]);
      expect(parsed).toEqual(expected);
      expect(out[0]).not.toContain(fakeKey);
      expect(out[0]).not.toContain('AWS');
      expect(out[0]).not.toContain('Amazon');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
