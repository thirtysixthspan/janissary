import { beforeAll, describe, expect, it } from 'vitest';
import vitestPlugin from '@vitest/eslint-plugin';
import { ESLint } from 'eslint';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// The test-lint blocks in `eslint.test-lint.mjs` are mostly selectors and patterns, which stop
// reporting silently if they stop matching. Technique copied from
// `src/eslint-serve-web-boundary.test.ts`. The `ESLint` class applies no suppressions, so these
// cases see raw messages whatever the baseline holds.

const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfigFile: path.join(process.cwd(), 'eslint.config.mjs'),
});

const SLEEP = 'Avoid real sleeps in tests: use fake timers (vi.useFakeTimers with vi.advanceTimersByTimeAsync), vi.waitFor, or await the event itself.';
const RANDOM = 'Use fixed or seeded values in tests; Math.random makes a failure unrepeatable.';
const NETWORK = 'Tests must not reach a non-loopback host; serve the response from a local server on 127.0.0.1 or stub fetch.';
const SNAPSHOT = 'Snapshot assertions are not used in this repository; assert the specific values instead.';
const REEXPORT = 'Import the symbol from its defining module instead of re-exporting it (ai/guidelines/imports-and-barrel-files.md).';

// Interpolated so `unicorn/prefer-https` does not read these fixtures as real plain-HTTP links.
const PLAIN = 'http';

const SERVER_TEST = 'src/example.test.ts';
const TEST_PATHS = [SERVER_TEST, 'web/src/example.test.tsx', 'scripts/example.test.mjs'];

async function messagesFor(source: string, filePath: string) {
  const [result] = await eslint.lintText(source, { filePath: path.join(process.cwd(), filePath) });
  return result.messages;
}

async function reported(source: string, ruleId: string, filePath = SERVER_TEST) {
  const messages = await messagesFor(source, filePath);
  return messages.filter((message) => message.ruleId === ruleId).map((message) => message.message);
}

const inTest = (body: string, title = 'reports the original rejection') =>
  `import { expect, it } from 'vitest';\nit('${title}', async () => { ${body} });\n`;

describe('test lint', () => {
  beforeAll(async () => {
    await messagesFor('export {};', SERVER_TEST);
  }, 30_000);

  it.each(TEST_PATHS)('applies the Vitest preset to %s', async (filePath) => {
    const focused = "import { expect, it } from 'vitest';\nit.only('adds two numbers', () => { expect(1 + 1).toBe(2); });\n";
    expect(await reported(focused, 'vitest/no-focused-tests', filePath)).toHaveLength(1);
  });

  it('reports disabled tests as errors so they can be baselined', async () => {
    const skipped = "import { expect, it } from 'vitest';\nit.skip('adds two numbers', () => { expect(1 + 1).toBe(2); });\n";
    const messages = await messagesFor(skipped, SERVER_TEST);
    const disabled = messages.filter((message) => message.ruleId === 'vitest/no-disabled-tests');
    expect(disabled.map((message) => message.severity)).toEqual([2]);
  });

  it('leaves files that are not tests alone', async () => {
    const focused = "import { expect, it } from 'vitest';\nit.only('works', () => { expect(Math.random()).toBe(2); });\n";
    const messages = await messagesFor(focused, 'scripts/example.mjs');
    expect(messages.filter((message) =>
      message.ruleId?.startsWith('vitest/') || message.ruleId === 'no-restricted-properties')).toEqual([]);
  });

  describe('real sleeps', () => {
    it.each([
      ['a literal delay', inTest('await new Promise((r) => setTimeout(r, 50)); expect(1).toBe(1);')],
      ['a delay in a block body', inTest('await new Promise((r) => { setTimeout(r, 50); }); expect(1).toBe(1);')],
      ['a delay held in a variable', inTest('const ms = 50; await new Promise((r) => setTimeout(r, ms)); expect(1).toBe(1);')],
      ['a node:timers/promises import', "import { setTimeout } from 'node:timers/promises';\nvoid setTimeout;\n"],
      ['a timers/promises import', "import { setTimeout } from 'timers/promises';\nvoid setTimeout;\n"],
    ])('rejects %s as a sleep', async (_name, source) => {
      expect(await reported(source, 'no-restricted-syntax')).toEqual([SLEEP]);
    });

    it.each(TEST_PATHS)('rejects a sleep in %s', async (filePath) => {
      const source = inTest('await new Promise((r) => setTimeout(r, 50)); expect(1).toBe(1);');
      expect(await reported(source, 'no-restricted-syntax', filePath)).toEqual([SLEEP]);
    });

    it.each([
      ['a zero-delay tick', inTest('await new Promise((r) => setTimeout(r, 0)); expect(1).toBe(1);')],
      ['a bare scheduled callback', inTest('const callback = () => {}; setTimeout(callback, 100); expect(1).toBe(1);')],
    ])('allows %s in a test', async (_name, source) => {
      expect(await reported(source, 'no-restricted-syntax')).toEqual([]);
    });
  });

  describe('unseeded randomness', () => {
    it('rejects a Math.random call', async () => {
      expect(await reported(inTest('expect(Math.random()).toBe(1);'), 'no-restricted-properties'))
        .toEqual([expect.stringContaining(RANDOM)]);
    });

    it('allows node:crypto functions and the clock', async () => {
      const source = `import { randomUUID } from 'node:crypto';\n${inTest('expect(randomUUID()).not.toBe(Date.now());')}`;
      expect(await reported(source, 'no-restricted-properties')).toEqual([]);
    });
  });

  describe('real network requests', () => {
    it.each([
      ['fetch of a remote host', "await fetch('https://example.com/');"],
      ['fetch of a remote host with a dynamic path', 'await fetch(`https://example.com/${id}`);'],
      ['fetch of a host that only starts like loopback', `await fetch('${PLAIN}://localhost.example.com/');`],
      ['http.get of a remote host', `http.get('${PLAIN}://example.com/');`],
      ['http.request of a remote host', `http.request('${PLAIN}://example.com/');`],
      ['https.get of a remote host', "https.get('https://example.com/');"],
      ['https.request of a remote host', "https.request('https://example.com/');"],
    ])('rejects %s in a test', async (_name, call) => {
      expect(await reported(inTest(`${call} expect(1).toBe(1);`), 'no-restricted-syntax')).toEqual([NETWORK]);
    });

    it.each([
      ['a loopback address with a dynamic port', 'await fetch(`http://127.0.0.1:${port}/`);'],
      ['a loopback address without a port', "http.get('http://127.0.0.1/');"],
      ['localhost', "await fetch('http://localhost/');"],
      ['IPv6 loopback', "await fetch('http://[::1]:8080/');"],
      ['a host that is interpolated', 'await fetch(`http://${host}/`);'],
      ['a URL that is not a literal', 'await fetch(url);'],
      ['a relative URL', "await fetch('/open/1');"],
      ['another method taking a remote URL', "client.get('https://example.com/');"],
    ])('allows %s in a test', async (_name, call) => {
      expect(await reported(inTest(`${call} expect(1).toBe(1);`), 'no-restricted-syntax')).toEqual([]);
    });
  });

  describe('assertions', () => {
    it.each([
      ['expect', 'expect(1).toBe(1);'],
      ['a helper named expect*', 'expectRejected(promise);'],
      ['assert', 'assert(value);'],
      ['an assert member', 'assert.equal(value, 1);'],
    ])('counts %s as an assertion', async (_name, body) => {
      expect(await reported(inTest(body), 'vitest/expect-expect')).toEqual([]);
    });

    it('counts a registered helper only in the file it is registered for', async () => {
      const source = inTest("refused(result, 'reason');");
      expect(await reported(source, 'vitest/expect-expect', 'src/memory/validate.test.ts')).toEqual([]);
      expect(await reported(source, 'vitest/expect-expect', 'src/editor-suggest/handler.test.ts')).toHaveLength(1);
    });

    it('rejects a test with no assertion', async () => {
      expect(await reported(inTest('run();'), 'vitest/expect-expect')).toHaveLength(1);
    });

    it('rejects a positive bare call check and allows a negated one', async () => {
      expect(await reported(inTest('expect(spy).toHaveBeenCalled();'), 'vitest/prefer-called-with')).toHaveLength(1);
      expect(await reported(inTest('expect(spy).toBeCalled();'), 'vitest/prefer-called-with')).toHaveLength(1);
      expect(await reported(inTest('expect(spy).not.toHaveBeenCalled();'), 'vitest/prefer-called-with')).toEqual([]);
    });

    it('allows a bare toHaveBeenCalledOnce call check', async () => {
      expect(await reported(inTest('expect(spy).toHaveBeenCalledOnce();'), 'vitest/prefer-called-with')).toEqual([]);
    });

    it.each([
      ['toMatchSnapshot', 'expect(value).toMatchSnapshot();'],
      ['toMatchInlineSnapshot', 'expect(value).toMatchInlineSnapshot();'],
      ['toMatchFileSnapshot', "await expect(value).toMatchFileSnapshot('value.txt');"],
      ['toThrowErrorMatchingSnapshot', 'expect(run).toThrowErrorMatchingSnapshot();'],
      ['toThrowErrorMatchingInlineSnapshot', 'expect(run).toThrowErrorMatchingInlineSnapshot();'],
      ['a snapshot of a resolved value', 'await expect(promise).resolves.toMatchSnapshot();'],
      ['a snapshot of a rejection', 'await expect(promise).rejects.toThrowErrorMatchingSnapshot();'],
      ['a soft toMatchSnapshot', 'expect.soft(value).toMatchSnapshot();'],
      ['a soft toMatchInlineSnapshot', 'expect.soft(value).toMatchInlineSnapshot();'],
      ['a soft toMatchFileSnapshot', "await expect.soft(value).toMatchFileSnapshot('value.txt');"],
      ['a soft toThrowErrorMatchingSnapshot', 'expect.soft(run).toThrowErrorMatchingSnapshot();'],
      ['a soft toThrowErrorMatchingInlineSnapshot', 'expect.soft(run).toThrowErrorMatchingInlineSnapshot();'],
      ['a soft snapshot of a resolved value', 'await expect.soft(promise).resolves.toMatchSnapshot();'],
      ['a soft snapshot of a rejection', 'await expect.soft(promise).rejects.toThrowErrorMatchingSnapshot();'],
      ['a polled toMatchFileSnapshot', "await expect.poll(read).toMatchFileSnapshot('value.txt');"],
    ])('rejects %s as a snapshot', async (_name, body) => {
      expect(await reported(inTest(body), 'vitest/no-restricted-matchers')).toEqual([SNAPSHOT]);
    });

    it.each([
      ['a soft assertion', 'expect.soft(value).toBe(1);'],
      ['a polled assertion', 'await expect.poll(read).toBe(1);'],
    ])('allows %s on a specific value', async (_name, body) => {
      expect(await reported(inTest(body), 'vitest/no-restricted-matchers')).toEqual([]);
    });

    it('rejects a conditional in a test body', async () => {
      const source = inTest('if (ready) { run(); } expect(1).toBe(1);');
      expect(await reported(source, 'vitest/no-conditional-in-test')).toHaveLength(1);
    });

    it.each([
      ['an if in a loop', 'for (const item of items) { if (item) { run(); } }'],
      ['an if in a try', 'try { if (ready) { run(); } } finally { stop(); }'],
      ['an if in a nested callback', 'items.forEach((item) => { if (item) { run(); } });'],
      ['a ternary', 'run(ready ? 1 : 2);'],
      ['a switch', 'switch (kind) { case 1: { run(); break; } default: { stop(); } }'],
    ])('does not report %s, a documented limit of the conditional check', async (_name, body) => {
      expect(await reported(inTest(`${body} expect(1).toBe(1);`), 'vitest/no-conditional-in-test')).toEqual([]);
    });
  });

  describe('test titles', () => {
    it.each([
      ['one word', 'works'],
      ['two words', 'works fine'],
      ['a leading should', 'should report the error'],
    ])('rejects a title with %s', async (_name, title) => {
      expect(await reported(inTest('expect(1).toBe(1);', title), 'vitest/valid-title')).toHaveLength(1);
    });

    it.each(['reports the original rejection', 'reports what should happen'])('allows the title "%s"', async (title) => {
      expect(await reported(inTest('expect(1).toBe(1);', title), 'vitest/valid-title')).toEqual([]);
    });

    it.each([
      ['an interpolated title', '`should ${verb}`'],
      ['a concatenated title', "'should ' + verb"],
    ])('does not report %s, a documented limit of the title check', async (_name, title) => {
      const source = `import { expect, it } from 'vitest';\nit(${title}, () => { expect(1).toBe(1); });\n`;
      expect(await reported(source, 'vitest/valid-title')).toEqual([]);
    });

    it('holds test() titles to the same shape as it() titles', async () => {
      const source = "import { expect, test } from 'vitest';\ntest('works', () => { expect(1).toBe(1); });\n";
      expect(await reported(source, 'vitest/valid-title')).toHaveLength(1);
    });
  });

  describe('with fixes on', () => {
    const fixing = new ESLint({
      cwd: process.cwd(),
      overrideConfigFile: path.join(process.cwd(), 'eslint.config.mjs'),
      fix: true,
    });

    async function fixed(source: string) {
      const [result] = await fixing.lintText(source, { filePath: path.join(process.cwd(), SERVER_TEST) });
      return { output: result.output, rules: result.messages.map((message) => message.ruleId) };
    }

    it.each([
      ['toHaveBeenCalled', 'vitest/prefer-called-with', inTest('expect(spy).toHaveBeenCalled();')],
      ['toBeCalled', 'vitest/prefer-called-with', inTest('expect(spy).toBeCalled();')],
      ['a count and arguments checked apart', 'vitest/prefer-called-exactly-once-with', inTest('\nexpect(spy).toHaveBeenCalledOnce();\nact();\nexpect(spy).toHaveBeenCalledWith(1);\n')],
      ['an assertion awaited later', 'vitest/valid-expect', inTest("const outcome = expect(pending).rejects.toThrow('late'); advance(); await outcome;")],
      ['an async wrapper', 'vitest/no-unneeded-async-expect-function', inTest("await expect(async () => { await run(); }).rejects.toThrow('late');")],
      ['a node:test import', 'vitest/no-import-node-test', "import { test } from 'node:test';\nvoid test;\n"],
      ['a focused test', 'vitest/no-focused-tests', "import { expect, it } from 'vitest';\nit.only('adds two numbers', () => { expect(1 + 1).toBe(2); });\n"],
      ['a padded title', 'vitest/valid-title', inTest('expect(1).toBe(1);', ' reports the original rejection')],
    ])('reports %s without rewriting it', async (_name, ruleId, source) => {
      const { output, rules } = await fixed(source);
      expect(output).toBeUndefined();
      expect(rules).toContain(ruleId);
    });

    it('still applies the fixes of other rules', async () => {
      const { output } = await fixed(inTest('let total = 2; expect(total).toBe(2); expect(spy).toHaveBeenCalled();'));
      expect(output).toBe(inTest('const total = 2; expect(total).toBe(2); expect(spy).toHaveBeenCalled();'));
    });
  });

  // ESLint's cache key names a plugin only by its `meta`, so a wrapper edit must show there.
  it('puts the test-lint source in the cache key', async () => {
    const config = await eslint.calculateConfigForFile(path.join(process.cwd(), SERVER_TEST));
    const source = readFileSync(path.join(process.cwd(), 'eslint.test-lint.mjs'));
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
    expect(config.toJSON().plugins).toContain(`vitest:vitest@${vitestPlugin.meta.version}+${hash}`);
  });

  it('keeps the re-export ban in server tests beside the determinism rules', async () => {
    const source = `export { x } from './y.js';\nexport * from './z.js';\n${inTest('await new Promise((r) => setTimeout(r, 50)); expect(1).toBe(1);')}`;
    expect(await reported(source, 'no-restricted-syntax')).toEqual([REEXPORT, REEXPORT, SLEEP]);
  });
});
