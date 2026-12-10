// The harness identity a harness process can read back: its own harness name, and the model and
// effort it was launched with. A caller copies them into a delegated launch so its child runs the
// same harness, model, and effort. `harnessSpawnEnv` sets them; this module has no dependencies so
// the PTY layer can strip them without loading the spawn environment's browser machinery, and the
// PTY and frame layers can share one shape for the model and effort a launch carries.
export const HARNESS_ENV = {
  harness: 'JANISSARY_HARNESS',
  model: 'JANISSARY_MODEL',
  effort: 'JANISSARY_EFFORT',
};

// A harness launched without a model or effort must not see its parent's, so the identity names are
// removed from whatever environment a harness inherits before its own are added.
export function withoutHarnessIdentity(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const filtered = { ...env };
  for (const variable of Object.values(HARNESS_ENV)) delete filtered[variable];
  return filtered;
}

// A launch's model and effort, each key present only when the launch named it.
export function optionalModelAndEffort(model: string | undefined, effort: string | undefined): { model?: string; effort?: string } {
  return { ...(model !== undefined && { model }), ...(effort !== undefined && { effort }) };
}
