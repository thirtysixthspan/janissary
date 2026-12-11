// One keyed table of published handles, shared by the registries that let a
// surface publish what a later reader finds by key — a drop target under the
// key its own element carries, a terminal under the container it renders
// into. Registration returns the function that removes the entry again, and
// the removal leaves a later registration under the same key in place, so a
// remount's cleanup ordering cannot drop its successor.
export function createKeyedRegistry<Key, Handle>() {
  const handles = new Map<Key, Handle>();
  const register = (key: Key, handle: Handle): (() => void) => {
    handles.set(key, handle);
    return () => { if (handles.get(key) === handle) handles.delete(key); };
  };
  const lookup = (key: Key): Handle | undefined => handles.get(key);
  const entries = (): IterableIterator<[Key, Handle]> => handles.entries();
  return { register, lookup, entries };
}
