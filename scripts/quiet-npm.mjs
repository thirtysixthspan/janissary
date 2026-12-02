import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCheck } from './check-process.mjs';

const TEST_SCRIPTS = new Set(['test', 'test:diff', 'test:diff:server', 'test:diff:web']);

export function makeDescriptor(script, selection = []) {
  const override = selection.some((arg) => arg === '--reporter' || arg.startsWith('--reporter='));
  const reporter = TEST_SCRIPTS.has(script) && !override ? ['--reporter=minimal'] : [];
  const alias = `${script}:quiet`;
  const suffix = selection.length === 0 ? '' : ` ${selection.join(' ')}`;
  return {
    name: alias,
    executable: 'npm',
    args: ['run', script, '--', ...selection, ...reporter],
    display: `npm --silent run ${alias}${suffix}`,
  };
}

export function statusLine(result) {
  if (result.status === 'pass') return `${result.name} ✓ (${result.time}ms)`;
  const log = result.log === undefined ? '' : ` · log: ${result.log}`;
  return `${result.name} ✗ (${result.time}ms) ${result.cause}${log}`;
}

export async function main(argv = process.argv.slice(2)) {
  const [script, ...selection] = argv;
  if (script === undefined) {
    console.error('usage: npm --silent run <script>:quiet [args...]');
    return 1;
  }
  const result = await runCheck(makeDescriptor(script, selection), Date.now(), 'quiet');
  console.log(statusLine(result));
  if (result.status === 'pass') return 0;
  return result.cancelled ? 130 : 1;
}

const invokedDirectly = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = await main();
