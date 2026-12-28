import { deferred } from '../deferred.js';

// The clock a guarded call runs against. `exempt` is for work the host does on the plugin's behalf
// while the plugin waits on it — running a whole application command, say — which is the host's time
// and must not be charged to the plugin. The clock stops while any exempted work is in flight and
// resumes with whatever budget the plugin had left once the last of it settles.
export type HandlerDeadline = {
  exempt<Value>(work: () => Promise<Value>): Promise<Value>;
};

// Bounds a call into a plugin handler that returns a promise: a handler that blocks synchronously
// outruns this, which is why the trust note in each host's `api/index.ts` says what a plugin module is
// allowed to do at import time. Shared by the server and the web hosts, so both sides time a
// misbehaving handler the same way and report it in the same words.
export async function guardPluginCall<Result>(
  call: (deadline: HandlerDeadline) => Result | Promise<Result>,
  timeoutMs: number,
): Promise<Result> {
  let remaining = timeoutMs;
  let startedAt = 0;
  let holds = 0;
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const { promise: timeout, reject: expire } = deferred<never>();

  const arm = () => {
    startedAt = Date.now();
    timer = setTimeout(() => { expire(new Error(`handler timed out after ${timeoutMs} ms`)); }, remaining);
  };
  const deadline: HandlerDeadline = {
    exempt: async (work) => {
      holds += 1;
      if (holds === 1) {
        clearTimeout(timer);
        remaining = Math.max(0, remaining - (Date.now() - startedAt));
      }
      try {
        return await work();
      } finally {
        holds -= 1;
        if (holds === 0 && !settled) arm();
      }
    },
  };

  arm();
  try {
    const running = (async () => call(deadline))();
    return await Promise.race([running, timeout]);
  } finally {
    settled = true;
    clearTimeout(timer);
  }
}

export type LazyPluginLoader<PluginModule> = {
  load(plugin: string): Promise<PluginModule>;
  cached(plugin: string): PluginModule | undefined;
  forget(plugin: string): PluginModule | undefined;
  loadedPlugins(): readonly string[];
};

// The lazy-load half of the client plugin hosts: one guarded load per plugin, shared while in
// flight and cached afterwards, so a hung chunk fetch times out instead of hanging the host that
// asked for it. `validateModule` turns a loaded chunk into the host's usable shape or throws the
// host's refusal reason; what the host does with the module stays with the host.
export function createLazyPluginLoader<LoadedModule, PluginModule>(
  loaders: Record<string, () => Promise<LoadedModule>>,
  validateModule: (loaded: LoadedModule) => PluginModule,
  timeoutMs: number,
): LazyPluginLoader<PluginModule> {
  const modules = new Map<string, PluginModule>();
  const loading = new Map<string, { ticket: object; promise: Promise<PluginModule> }>();
  return {
    load: (plugin) => {
      const cached = modules.get(plugin);
      if (cached) return Promise.resolve(cached);
      const inFlight = loading.get(plugin);
      if (inFlight) return inFlight.promise;
      const ticket = {};
      const pending = (async () => {
        const loader = loaders[plugin];
        if (!loader) throw new Error('has no loader');
        const loaded = await guardPluginCall(() => loader(), timeoutMs);
        const pluginModule = validateModule(loaded);
        if (loading.get(plugin)?.ticket === ticket) modules.set(plugin, pluginModule);
        return pluginModule;
      })();
      loading.set(plugin, { ticket, promise: pending });
      return pending;
    },
    cached: (plugin) => modules.get(plugin),
    forget: (plugin) => {
      const cached = modules.get(plugin);
      modules.delete(plugin);
      loading.delete(plugin);
      return cached;
    },
    loadedPlugins: () => [...modules.keys()],
  };
}

export type DisabledPlugins = {
  disable(plugin: string, reason: string): void;
  has(plugin: string): boolean;
  reason(plugin: string): string | undefined;
  disabled(): readonly string[];
  clear(): void;
};

// The disable-once half of the client plugin hosts: the first disable records the reason and
// runs the host's cleanup and reporting, and every later disable of the same plugin is a no-op.
export function createDisabledPlugins(
  onDisabled: (plugin: string, reason: string) => void,
): DisabledPlugins {
  const reasons = new Map<string, string>();
  return {
    disable: (plugin, reason) => {
      if (reasons.has(plugin)) return;
      reasons.set(plugin, reason);
      onDisabled(plugin, reason);
    },
    has: (plugin) => reasons.has(plugin),
    reason: (plugin) => reasons.get(plugin),
    disabled: () => [...reasons.keys()],
    clear: () => { reasons.clear(); },
  };
}
