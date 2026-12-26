import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { loadConfig } from '../config.js';
import { runInit } from './init-command.js';

const CUSTOM_CONFIG = '{"transcriptMaxLines":100}\n';
const QUESTION = 'Overwrite it with the default settings? [y/N]';

let scratch: string;
let projectDir: string;
let configPath: string;

function fakeTerminal(isTTY: boolean) {
  const output = new PassThrough({ encoding: 'utf8' });
  let printed = '';
  output.on('data', (chunk: string) => { printed += chunk; });
  return { input: Object.assign(new PassThrough(), { isTTY }), output, printed: () => printed };
}

function writeCustomConfig(): void {
  mkdirSync(path.dirname(configPath), { recursive: true });
  writeFileSync(configPath, CUSTOM_CONFIG);
}

function launchDefaults(): string {
  const launched = path.join(scratch, 'launched');
  mkdirSync(launched);
  loadConfig(launched);
  return readFileSync(path.join(launched, '.janissary', 'config.json'), 'utf8');
}

beforeEach(() => {
  const temporary = path.join(process.cwd(), 'temp');
  mkdirSync(temporary, { recursive: true });
  scratch = mkdtempSync(path.join(temporary, 'init-command-test-'));
  projectDir = path.join(scratch, 'project');
  mkdirSync(projectDir);
  configPath = path.join(projectDir, '.janissary', 'config.json');
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe('runInit', () => {
  it('installs the config a first launch would write, without asking', async () => {
    const terminal = fakeTerminal(true);

    await runInit(projectDir, terminal);

    expect(readFileSync(configPath, 'utf8')).toBe(launchDefaults());
    expect(terminal.printed()).not.toContain(QUESTION);
    expect(terminal.printed()).toContain('Installed .janissary/config.json with the default settings.\n');
  });

  it.each(['y\n', 'YES\n'])('overwrites an existing config when the answer is %j', async (answer) => {
    writeCustomConfig();
    const terminal = fakeTerminal(true);
    terminal.input.end(answer);

    await runInit(projectDir, terminal);

    expect(terminal.printed()).toContain(QUESTION);
    expect(readFileSync(configPath, 'utf8')).toBe(launchDefaults());
    expect(terminal.printed()).toContain('Overwrote .janissary/config.json with the default settings.\n');
  });

  it.each(['n\n', '\n', 'yep\n', ''])('keeps an existing config when the input is %j', async (answer) => {
    writeCustomConfig();
    const terminal = fakeTerminal(true);
    terminal.input.end(answer);

    await runInit(projectDir, terminal);

    expect(terminal.printed()).toContain(QUESTION);
    expect(readFileSync(configPath, 'utf8')).toBe(CUSTOM_CONFIG);
    expect(terminal.printed()).toContain('Kept the existing .janissary/config.json.\n');
  });

  it('keeps an existing config without asking when the input is not a terminal', async () => {
    writeCustomConfig();
    const terminal = fakeTerminal(false);
    terminal.input.end('y\n');

    await runInit(projectDir, terminal);

    expect(terminal.printed()).not.toContain(QUESTION);
    expect(readFileSync(configPath, 'utf8')).toBe(CUSTOM_CONFIG);
    expect(terminal.printed()).toContain('Kept the existing .janissary/config.json.\n');
  });

  it('writes nothing until the question is answered', async () => {
    writeCustomConfig();
    const terminal = fakeTerminal(true);

    const running = runInit(projectDir, terminal);
    await expect.poll(terminal.printed).toContain(QUESTION);
    expect(readdirSync(projectDir)).toEqual(['.janissary']);

    terminal.input.end('n\n');
    await running;
    expect(existsSync(path.join(projectDir, 'product', 'backlog', 'issues.md'))).toBe(true);
  });
});
