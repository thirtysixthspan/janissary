import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import { openRemoteTabPort } from '../file-read/remote-tab-port.js';
import { readRemoteDirectory } from './remote-directory.js';

vi.mock('../file-read/remote-tab-port.js', () => ({ openRemoteTabPort: vi.fn() }));

const managers = {} as Managers;

function fakePort(readDirectory: () => Promise<{ name: string; dir: boolean }[]>) {
  const port = { readDirectory: vi.fn(readDirectory), dispose: vi.fn() };
  vi.mocked(openRemoteTabPort).mockReturnValue({ port, workspace: '/srv/work' } as never);
  return port;
}

beforeEach(() => {
  vi.mocked(openRemoteTabPort).mockReset();
});

describe('readRemoteDirectory', () => {
  it('lists the directory in the tab\'s remote workspace and releases the port', async () => {
    const port = fakePort(async () => [{ name: 'src', dir: true }, { name: 'main.ts', dir: false }]);

    const listing = await readRemoteDirectory(managers, 'shell1', '/srv/work/app');

    expect(openRemoteTabPort).toHaveBeenCalledWith(managers, 'shell1', 'complete');
    expect(port.readDirectory).toHaveBeenCalledWith('/srv/work', '/srv/work/app');
    expect(listing?.names).toEqual(['src', 'main.ts']);
    expect(listing?.isDirectory('src')).toBe(true);
    expect(listing?.isDirectory('main.ts')).toBe(false);
    expect(port.dispose).toHaveBeenCalledTimes(1);
  });

  it('answers nothing when the tab has no remote channel', async () => {
    vi.mocked(openRemoteTabPort).mockReturnValue(undefined);

    await expect(readRemoteDirectory(managers, 'shell1', '/srv/work')).resolves.toBeUndefined();
  });

  it('answers nothing and still releases the port when the far side refuses the directory', async () => {
    const port = fakePort(async () => { throw new Error('forbidden'); });

    await expect(readRemoteDirectory(managers, 'shell1', '/etc')).resolves.toBeUndefined();
    expect(port.dispose).toHaveBeenCalledTimes(1);
  });
});
