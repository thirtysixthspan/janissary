import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const extensionDir = path.join(import.meta.dirname, '..', 'chrome-extension');
const APP_ORIGIN = 'http://127.0.0.1:4321';

type KeyInit = { key: string; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean; repeat?: boolean };
type KeyListener = (event: KeyInit & { preventDefault: () => void }) => void;

// Runs the script in a stand-in for a frame whose ancestors are given nearest first, as the browser
// lists them. No ancestors makes it a top-level window.
function runPageKeys(ancestorOrigins: string[]) {
  const postMessage = vi.fn();
  const listeners: KeyListener[] = [];
  const frame: Record<string, unknown> = {
    location: { ancestorOrigins },
    addEventListener: (type: string, listener: KeyListener) => { if (type === 'keydown') listeners.push(listener); },
  };
  frame.self = frame;
  frame.top = ancestorOrigins.length === 0 ? frame : { postMessage };
  vm.runInNewContext(readFileSync(path.join(extensionDir, 'page-keys.js'), 'utf8'), { window: frame });
  return {
    postMessage,
    // Whether the script claimed the key, keeping the browser from acting on it.
    press: (init: KeyInit): boolean => {
      const preventDefault = vi.fn();
      for (const listener of listeners) listener({ ...init, preventDefault });
      return preventDefault.mock.calls.length > 0;
    },
  };
}

describe('chrome-extension page-keys.js', () => {
  it.each([
    ['the embedded page', [APP_ORIGIN]],
    ['a frame nested in it', ['https://example.com', APP_ORIGIN]],
  ])('claims Cmd+R in %s and asks the app to reload', (_where, ancestors) => {
    const frame = runPageKeys(ancestors);

    expect(frame.press({ key: 'r', metaKey: true })).toBe(true);
    expect(frame.postMessage.mock.calls).toEqual([[{ source: 'janissary-page-reload' }, APP_ORIGIN]]);
  });

  it('claims a held Cmd+R without asking again', () => {
    const frame = runPageKeys([APP_ORIGIN]);

    expect(frame.press({ key: 'r', metaKey: true, repeat: true })).toBe(true);
    expect(frame.postMessage).not.toHaveBeenCalled();
  });

  it.each([
    ['Ctrl+R', { key: 'r', ctrlKey: true }],
    ['Cmd+Shift+R', { key: 'R', metaKey: true, shiftKey: true }],
    ['Cmd+T', { key: 't', metaKey: true }],
    ['a plain r', { key: 'r' }],
  ])('leaves %s alone', (_name, init) => {
    const frame = runPageKeys([APP_ORIGIN]);

    expect(frame.press(init)).toBe(false);
    expect(frame.postMessage).not.toHaveBeenCalled();
  });

  it.each([
    ['a top-level window', []],
    ['a frame of another site', ['https://example.com']],
    ['a frame of a site whose name starts like a loopback address', [APP_ORIGIN.replace(':4321', '.example.com')]],
  ])('leaves Cmd+R to the browser in %s', (_where, ancestors) => {
    expect(runPageKeys(ancestors).press({ key: 'r', metaKey: true })).toBe(false);
  });

  it('is declared for every frame, including one with no address of its own', () => {
    const manifest = JSON.parse(readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8')) as {
      content_scripts: { js: string[] }[];
    };
    expect(manifest.content_scripts.find(({ js }) => js.includes('page-keys.js'))).toEqual({
      matches: ['<all_urls>'],
      match_origin_as_fallback: true,
      all_frames: true,
      js: ['page-keys.js'],
      run_at: 'document_start',
    });
  });
});
