import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageBus } from '../bus.js';
import { getMemory } from './actions.js';
import { closeMemoryStore, openMemoryStore, type MemoryStoreHandle } from './store.js';
import { withMemoryStore } from './with-store.js';

vi.mock('./store.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, openMemoryStore: vi.fn(), closeMemoryStore: vi.fn() };
});

const order: string[] = [];
const handle = { database: { exec: vi.fn(), prepare: () => ({ get: vi.fn() }) } } as unknown as MemoryStoreHandle;

beforeEach(() => {
  order.length = 0;
  vi.mocked(openMemoryStore).mockReturnValue(handle);
  vi.mocked(closeMemoryStore).mockImplementation(() => { order.push('close'); });
});

afterEach(() => {
  messageBus.clear();
  vi.clearAllMocks();
});

describe('withMemoryStore readiness', () => {
  it('publishes store-ready after the handle closes', () => {
    messageBus.on('memory', 'store-ready', () => { order.push('event'); });

    const result = withMemoryStore('store-1', true, (store) => {
      expect(store).toBe(handle);
      return 'done';
    });

    expect(result).toBe('done');
    expect(order).toEqual(['close', 'event']);
  });

  it('publishes store-ready for a missing-record answer too', () => {
    const events: unknown[] = [];
    messageBus.on('memory', 'store-ready', (event) => { events.push(event); });

    const result = getMemory({ memory: 'store-2', action: 'get', id: 1 });

    expect(result).toEqual({ text: 'No memory 1 in store store-2.', isError: true });
    expect(events).toEqual([{ type: 'store-ready', memory: 'store-2' }]);
    expect(closeMemoryStore).toHaveBeenCalledWith(handle);
  });

  it('publishes nothing when the id is refused before openMemoryStore', () => {
    const events: unknown[] = [];
    messageBus.on('memory', 'store-ready', (event) => { events.push(event); });
    vi.mocked(openMemoryStore).mockImplementation(() => { throw new Error('invalid id'); });

    expect(() => withMemoryStore('bad', true, () => 'never')).toThrow('invalid id');
    expect(events).toEqual([]);
    expect(closeMemoryStore).not.toHaveBeenCalled();
  });
});
