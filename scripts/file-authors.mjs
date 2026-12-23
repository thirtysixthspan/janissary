#!/usr/bin/env node
// Print who has committed to a file, with each author's commit count and latest commit date.
//
// Usage: ./scripts/run.mjs file-authors [--since <date>] <path>

import { execSync } from 'node:child_process';
import { summarizeAuthors } from './author-summary.mjs';

const USAGE = 'Usage: file-authors [--since <date>] <path>';

function parseSince(args) {
  const rest = [];
  let since;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument.startsWith('--since=')) {
      since = argument.slice('--since='.length);
      if (since === '') return { since: undefined, rest, error: '--since needs a date' };
    } else if (argument === '--since') {
      since = args[index + 1];
      if (since === undefined || since.startsWith('-')) return { since: undefined, rest, error: '--since needs a date' };
      index += 1;
    } else {
      rest.push(argument);
    }
  }
  return { since, rest, error: undefined };
}

const { since, rest, error } = parseSince(process.argv.slice(2));
if (error !== undefined || rest.length !== 1) {
  console.error(error === undefined ? USAGE : `file-authors: ${error}`);
  process.exit(1);
}

const [file] = rest;
const range = since === undefined ? '' : `--since="${since}" `;
const log = execSync(`git log ${range}--format="%as %an" -- "${file}"`, { encoding: 'utf8' });
const summary = summarizeAuthors(log.split('\n').filter(Boolean));

console.log(`${file}: ${summary.length} author(s), first listed last committed on ${summary[0].last}`);
for (const { name, commits, last } of summary) console.log(`  ${commits}  ${name}  ${last}`);
