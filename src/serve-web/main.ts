import { run } from './run.js';

await run(process.argv.slice(2), {
  write: (text) => process.stdout.write(text),
  exit: (code) => process.exit(code),
});
