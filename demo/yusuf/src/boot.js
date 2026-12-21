import { showLoadFailure } from './status.js';

try {
  const { start } = await import('./main.js');
  await start();
} catch {
  showLoadFailure();
}
