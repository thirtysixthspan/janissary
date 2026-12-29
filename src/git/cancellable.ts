import { spawn } from 'node:child_process';

function firstLine(text: string): string | undefined {
  return text.split('\n').map((line) => line.trim()).find((line) => line.length > 0);
}

export function startCancellableGit(
  args: string[],
  { operation, env, keepStderr }: { operation: string; env?: NodeJS.ProcessEnv; keepStderr?: boolean },
): { ready: Promise<void>; cancel: () => void } {
  const child = spawn('git', args, {
    stdio: ['ignore', 'ignore', keepStderr ? 'pipe' : 'ignore'],
    ...(env && { env }),
  });
  let cancelled = false;
  let stderr = '';
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (chunk: string) => { stderr += chunk; });
  const ready = new Promise<void>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => {
      if (cancelled) reject(new Error(`git ${operation} cancelled.`));
      else if (code === 0) resolve();
      else reject(new Error(firstLine(stderr) ?? `git ${operation} exited with code ${String(code)}`));
    });
  });
  return {
    ready,
    cancel: () => {
      if (cancelled || child.exitCode !== null || child.signalCode !== null) return;
      cancelled = true;
      child.kill();
    },
  };
}
