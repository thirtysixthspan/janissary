#!/usr/bin/env node
// Fast diff-scoped checks: lint changed files, typecheck affected projects (incremental),
// run related tests. Checks run concurrently by default and a failing check prints its buffered
// output. `--seq` runs them one at a time and stops at the first failure. `--quiet` keeps each
// check's full output in a retained log and prints one status line per check.
//
//   npm run check:diff           # concurrent lint + tsc + test
//   npm run check:diff -- --seq  # sequential (fail-fast) for debugging
//   npm run check:diff -- --quiet  # one status line per check, with logs on failure
//   npm run check:diff -- --base origin/master  # also the changes committed since that ref

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBaseRef } from './base-ref.mjs';
import { changedFiles } from './changed-files.mjs';
import { runCheck } from './check-process.mjs';
import { selectChecks } from './diff-checks.mjs';

// eslint-disable-next-line unicorn/no-exports-in-scripts
export function quietStatusLine(result) {
  if (result.status === 'skipped') return `${result.name} - skipped`;
  if (result.status === 'pass') return `${result.name} ✓ (${result.time}ms)`;
  const log = result.log === undefined ? '' : ` · log: ${result.log}`;
  return `${result.name} ✗ (${result.time}ms) ${result.cause}${log}`;
}

function outputLines(output) {
  if (output.trim() === '') return [];
  const withoutTrailingNewline = output.endsWith('\n') ? output.slice(0, -1) : output;
  return withoutTrailingNewline.split('\n');
}

function printFailure(result) {
  console.log(`--- ${result.name} ✗ ${result.cause}: ${result.display} ---`);
  const lines = outputLines(result.output);
  if (lines.length === 0) {
    console.log('(no output)');
    return;
  }
  const omitted = Math.max(0, lines.length - 200);
  if (omitted > 0) console.log(`(… ${omitted} earlier lines omitted)`);
  console.log(lines.slice(-200).join('\n'));
}

function summaryLine(result) {
  if (result.status === 'skipped') return `${result.name} - skipped`;
  if (result.status === 'pass') return `${result.name} ✓ (${result.time}ms)`;
  return `${result.name} ✗ (${result.time}ms) ${result.cause}: ${result.display}`;
}

async function runOne(check, start, mode) {
  const result = await runCheck(check, start, mode);
  if (mode !== 'quiet' && result.status === 'fail') printFailure(result);
  return result;
}

// eslint-disable-next-line unicorn/no-exports-in-scripts
export async function main(argv = process.argv.slice(2)) {
  const { base, rest: options, error: baseError } = parseBaseRef(argv);
  if (baseError) {
    console.log(`check:diff: ${baseError}`);
    return 1;
  }
  const seq = options.includes('--seq');
  const quiet = options.includes('--quiet');

  let files;
  try {
    files = changedFiles(base);
  } catch (error) {
    console.log(`check:diff: cannot diff against ${base}: ${error.message.trim()}`);
    return 1;
  }
  if (files.length === 0) {
    console.log(base === undefined ? 'check:diff: no changes' : `check:diff: no changes against ${base}`);
    return 0;
  }

  const checks = selectChecks(files, base, quiet);

  if (checks.length === 0) {
    console.log('check:diff: no checks apply to the changed files');
    return 0;
  }

  const mode = quiet ? 'quiet' : 'detailed';
  console.log(`check:diff: running ${checks.map((check) => check.name).join(', ')}`);
  const startTime = Date.now();

  let results;
  if (seq) {
    results = [];
    let failed = false;
    for (const check of checks) {
      if (failed) {
        results.push({ ...check, status: 'skipped', cause: null, output: '', time: 0 });
        continue;
      }
      const result = await runOne(check, Date.now(), mode);
      results.push(result);
      if (result.status === 'fail' || result.cancelled) failed = true;
    }
  } else {
    results = await Promise.all(
      checks.map((check) => runOne(check, Date.now(), mode)),
    );
  }

  console.log('');
  for (const result of results) {
    console.log(quiet ? quietStatusLine(result) : summaryLine(result));
  }
  console.log(`total: ${Date.now() - startTime}ms`);
  if (quiet && results.some((result) => result.cancelled)) return 130;
  if (results.every((result) => result.status !== 'fail')) return 0;
  return 1;
}

const invokedDirectly = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = await main();
