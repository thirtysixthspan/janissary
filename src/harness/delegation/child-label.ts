export function delegatedHarnessLabel(harness: string, runId: string): string {
  return `${harness}-${runId.slice(-12)}`;
}
