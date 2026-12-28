import type { Command } from './types.js';
import type { TabPluginDeclaration } from '../plugins/api/index.js';
import type { TabPluginStatus } from '../plugins/status.js';
import { appendCommandOutput } from '../command/append.js';

function statusLine(
  declaration: TabPluginDeclaration,
  status: TabPluginStatus,
): string {
  const fields = [
    declaration.id,
    declaration.version,
    `api=${declaration.apiVersion}`,
    `state=${status.state}`,
  ];
  if (status.activationMs !== undefined) fields.push(`activation=${status.activationMs}ms`);
  if (status.reason !== undefined) fields.push(`reason=${status.reason}`);
  return fields.join(' ');
}

export const command: Command = {
  name: 'plugins',
  match: (input) => /^plugins\b/iu.test(input),
  samples: ['plugins', 'plugins list'],
  run: (input, tab, managers, invocation) => {
    const argument = input.replace(/^plugins\b\s*/iu, '').trim();
    if (argument) {
      appendCommandOutput(managers, tab.label, { input, output: 'Usage: plugins' }, invocation);
      return;
    }
    // Read the host's own declaration list rather than importing the catalog, so the printed rows
    // can never disagree with the plugins the running host actually knows about.
    for (const declaration of managers.plugins.declarations) {
      const status = managers.plugins.statusFor(declaration.id) ?? { state: 'declared' };
      appendCommandOutput(managers, tab.label, { input, output: statusLine(declaration, status) }, invocation);
    }
  },
};
