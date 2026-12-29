export type ProviderFailure = { name: string; reason: string };

export type FailureHeadings = { failed: string; everyFailed: string };

export function formatFailures(
  failures: readonly ProviderFailure[],
  headings: FailureHeadings,
): string {
  if (failures.length === 1) {
    const failure = failures[0];
    return `${headings.failed} (${failure.name}): ${failure.reason}.`;
  }
  return [
    headings.everyFailed,
    ...failures.map((failure) => `- ${failure.name}: ${failure.reason}`),
  ].join('\n');
}
