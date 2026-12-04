// The far host must prove it runs this Node release before it provisions a workspace or spawns a
// process. It is a floor, not a pin: the local `.nvmrc` selector stays on the 24 line.
const MINIMUM_NODE = [24, 10, 0];

const RELEASE = /^(\d+)\.(\d+)\.(\d+)/;

function refusal(installed: string): string {
  return `Remote Node.js is ${installed}. Update it to 24.10.0 or later.`;
}

export function refuseOldNode(installed: string): string | undefined {
  const parts = RELEASE.exec(installed)?.slice(1).map(Number);
  if (parts === undefined) return refusal(installed);
  for (const [index, minimum] of MINIMUM_NODE.entries()) {
    const found = parts[index];
    if (found > minimum) return undefined;
    if (found < minimum) return refusal(installed);
  }
  return undefined;
}
