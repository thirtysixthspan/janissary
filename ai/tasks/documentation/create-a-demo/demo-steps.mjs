#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cutReviewFrames, cutStills, videoSeconds } from './demo-steps/frames.mjs';
import { publishFiles } from './demo-steps/publish.mjs';
import { checkUpload, parseYoutubeText, youtubeTextProblems } from './demo-steps/youtube.mjs';

const DEMO_NAME = /^[a-z0-9-]+$/;
const root = process.cwd();

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { ...options, encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', error: result.error };
}

function clock(seconds) {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
}

function readYoutubeText(name) {
  const relative = `temp/create-a-demo/${name}/youtube.md`;
  try {
    return readFileSync(path.join(root, relative), 'utf8');
  } catch {
    throw new Error(`${relative}: cannot be read`);
  }
}

function report(problems) {
  for (const problem of problems) console.log(`Problem: ${problem}`);
  return problems.length === 0 ? 0 : 1;
}

const subcommands = {
  publish: {
    usage: '<name> <file>...',
    accepts: (rest) => rest.length > 0,
    run(name, files) {
      const result = publishFiles({ root, name, files, env: process.env, run });
      console.log(result.files.length === 0 ? `Nothing to publish: ${result.repository} already has these files` : `Published to ${result.repository}: ${result.files.join(', ')}`);
      console.log(`Commit: ${result.commit}`);
      return 0;
    },
  },
  frames: {
    usage: '<name>',
    accepts: (rest) => rest.length === 0,
    run(name) {
      const frames = cutReviewFrames({ root, name, run });
      console.log(`Pictures in temp/create-a-demo/${name}/review/, each line's start on the left and its end on the right:`);
      for (const { file, start, end, text } of frames) console.log(`${file}  ${clock(start)}-${clock(end)}  ${text}`);
      return 0;
    },
  },
  still: {
    usage: '<name> <seconds>',
    accepts: (rest) => rest.length === 1 && /^\d+(?:\.\d+)?$/.test(rest[0]),
    run(name, [at]) {
      const files = cutStills({ root, name, at: Number(at), run });
      for (const file of files) console.log(`Saved temp/create-a-demo/${name}/${file}`);
      return 0;
    },
  },
  'check-text': {
    usage: '<name>',
    accepts: (rest) => rest.length === 0,
    run(name) {
      const status = report(youtubeTextProblems(readYoutubeText(name), videoSeconds(root, name, run)));
      if (status === 0) console.log('youtube.md: ok');
      return status;
    },
  },
  'check-upload': {
    usage: '<name> <YouTube link>',
    accepts: (rest) => rest.length === 1,
    async run(name, [link]) {
      const { title } = parseYoutubeText(readYoutubeText(name));
      const upload = await checkUpload({ link, title, videoSeconds: videoSeconds(root, name, run) });
      console.log(`ID: ${upload.id}\nTitle: ${upload.title}\nLength: ${upload.length}\nVisibility: ${upload.visibility}`);
      return report(upload.problems);
    },
  },
};

async function main([command, name, ...rest]) {
  if (!Object.hasOwn(subcommands, command ?? '')) {
    console.error(`usage: demo-steps <${Object.keys(subcommands).join('|')}> <name>`);
    return 1;
  }
  const subcommand = subcommands[command];
  if (name === undefined || !subcommand.accepts(rest)) {
    console.error(`usage: demo-steps ${command} ${subcommand.usage}`);
    return 1;
  }
  if (!DEMO_NAME.test(name)) {
    console.log(`${name}: use only lowercase letters, digits and hyphens in a demo name`);
    return 1;
  }
  try {
    return await subcommand.run(name, rest);
  } catch (error) {
    console.log(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
