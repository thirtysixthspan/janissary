function isSource(moduleUrl: string): boolean {
  return moduleUrl.endsWith('.ts');
}

export function workerEntry(moduleUrl: string, entryStem: string): URL {
  const extension = isSource(moduleUrl) ? '.ts' : '.js';
  return new URL(`${entryStem}${extension}`, moduleUrl);
}

export function workerExecArgv(moduleUrl: string): string[] {
  if (!isSource(moduleUrl)) return [];
  const loader = `import { register } from ${JSON.stringify(import.meta.resolve('tsx/esm/api'))};\nregister();`;
  return ['--import', `data:text/javascript,${encodeURIComponent(loader)}`];
}
