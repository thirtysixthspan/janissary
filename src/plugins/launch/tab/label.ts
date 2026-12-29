import type { Managers } from '../../../managers.js';
import { poolCandidates, suffixCandidates } from '../../../launch-name/check.js';
import { resolveLocalLaunchName } from '../../../launch-name/local.js';
import type { TabPluginDeclaration, TabPluginLaunchRequest } from '../../api/index.js';
import type { PluginFailureOrigin } from '../../failure.js';

function* poolThenPrefix(prefix: string): Generator<string> {
  yield* poolCandidates();
  yield* suffixCandidates(prefix);
}

// The labels an unnamed launch draws from: a free agent-pool name, then the plugin's prefix, `shell`,
// `shell-2`, … — or the prefix alone for a declaration that sets `agentNamedTabs: false`, whose tabs
// are named for what they are rather than drawn from the pool.
export function launchLabelCandidates(declaration: TabPluginDeclaration): Generator<string> {
  return declaration.agentNamedTabs === false
    ? suffixCandidates(declaration.tabLabelPrefix)
    : poolThenPrefix(declaration.tabLabelPrefix);
}

// The label a launched plugin tab takes, or undefined once the name check refused it (and posted the
// refusal). A launch origin keeps its fixed label; a typed name is held to an agent launch's rules;
// an unnamed launch takes its label from `launchLabelCandidates`.
export function resolveLaunchLabel(
  managers: Managers, declaration: TabPluginDeclaration, origin: PluginFailureOrigin,
  request: TabPluginLaunchRequest,
): string | undefined {
  if (origin.launch) return origin.label;
  const name = request.name?.trim() ?? '';
  const explicit = name !== '';
  return resolveLocalLaunchName(managers, {
    creator: origin.label,
    name,
    explicit,
    workspace: request.workspace !== undefined,
    ...(!explicit && { candidates: launchLabelCandidates(declaration) }),
  });
}
