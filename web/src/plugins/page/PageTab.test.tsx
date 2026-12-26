import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import type { PagePayload } from '@shared/plugins/page/shared';
import type { TabPluginClientCapabilities } from '../api';
import { createPluginChordRegistry, PluginChordProvider } from '../PluginChords';
import { PageTab } from './PageTab';

function makePage(overrides: Partial<PagePayload> = {}): PagePayload {
  return { url: 'https://slashdot.org/', domain: 'slashdot.org', ...overrides };
}

function makeCapabilities(
  { active = true, onSplit, close = vi.fn() }:
  { active?: boolean; onSplit?: () => void; close?: () => void } = {},
) {
  const intent = vi.fn<(name: string, payload: unknown) => Promise<unknown>>(async () => null);
  const capabilities: TabPluginClientCapabilities = {
    resourceUrl: (reference) => reference,
    intent: async <Result,>(name: string, payload: unknown) =>
      intent(name, payload) as Promise<Result>,
    copyText: vi.fn(),
    splitAction: onSplit
      ? <button type="button" className="tab-split" onClick={onSplit}>Split</button>
      : null,
    active,
    label: 'page',
    claimedChords: ['meta+r'],
    dock: null,
    close,
    reportFailure: vi.fn(),
  };
  return { capabilities, intent, close };
}

function renderTab(
  page: PagePayload = makePage(),
  options: { active?: boolean; onSplit?: () => void; close?: () => void } = {},
) {
  const { capabilities, intent, close } = makeCapabilities(options);
  const chords = createPluginChordRegistry();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <PluginChordProvider registry={chords}>{children}</PluginChordProvider>
  );
  return { ...render(<PageTab payload={page} capabilities={capabilities} />, { wrapper }), intent, close, capabilities, chords };
}

// A real embedded site is on another origin, so the app may post to its frame but reading the frame's
// `history` throws, exactly as it does in a browser.
function crossOriginFrame(iframe: HTMLIFrameElement) {
  const frameWindow = iframe.contentWindow!;
  Object.defineProperty(frameWindow, 'history', {
    get() { throw new DOMException('Blocked a frame from accessing a cross-origin frame.', 'SecurityError'); },
  });
  return vi.spyOn(frameWindow, 'postMessage').mockImplementation(() => {});
}

function relayFromFrame(iframe: HTMLIFrameElement, url: string) {
  act(() => {
    globalThis.dispatchEvent(new MessageEvent('message', {
      data: { source: 'janissary-page-content', url, text: 'visible text' },
      source: iframe.contentWindow,
    }));
  });
}

describe('PageTab', () => {
  it('renders an iframe with the page URL as src', () => {
    const { container } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    const iframe = container.querySelector('iframe');
    expect(iframe).toBeInTheDocument();
    expect(iframe?.src).toBe('https://slashdot.org/');
  });

  it('sets the iframe title to the domain', () => {
    const { container } = renderTab(makePage({ domain: 'example.com', url: 'https://example.com/' }));
    expect(container.querySelector('iframe')?.title).toBe('example.com');
  });

  it('shows only the full URL in the metadata header', () => {
    const { container } = renderTab(makePage({ domain: 'example.com', url: 'https://example.com/path' }));
    expect(container.querySelector('.page-number')).toBeNull();
    expect(container.querySelector('.page-domain')).toBeNull();
    expect(container.querySelector('.page-url')?.textContent).toBe('https://example.com/path');
  });

  it('clicking the close button closes this tab', () => {
    const close = vi.fn();
    const { container } = renderTab(makePage(), { close });
    const closeButton = container.querySelector('.page-close');
    expect(closeButton).not.toBeNull();
    fireEvent.click(closeButton as Element);
    expect(close).toHaveBeenCalledOnce();
  });

  it('offers Split and covers an inactive iframe until its pane is focused', () => {
    const onSplit = vi.fn();
    const { container, getByRole } = renderTab(makePage(), { active: false, onSplit });
    fireEvent.click(getByRole('button', { name: 'Split' }));
    expect(onSplit).toHaveBeenCalledOnce();
    expect(container.querySelector('.page-focus-catcher')).toBeInTheDocument();
  });

  it('groups back, forward, and reload with the right-side actions after the URL', () => {
    const { container } = renderTab();
    const meta = container.querySelector('.page-meta')!;
    const actions = container.querySelector('.page-actions')!;
    const nav = actions.querySelector('.page-nav')!;
    expect(nav.querySelector('.page-back')).not.toBeNull();
    expect(nav.querySelector('.page-forward')).not.toBeNull();
    expect(nav.querySelector('.page-reload')).not.toBeNull();
    const url = meta.querySelector('.page-url')!;
    expect(url.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('clicking back asks a cross-origin embedded page to step back through its own history', () => {
    const { container } = renderTab();
    const post = crossOriginFrame(container.querySelector('iframe') as HTMLIFrameElement);
    fireEvent.click(container.querySelector('.page-back') as Element);
    expect(post).toHaveBeenCalledWith({ source: 'janissary-page-history', step: 'back' }, '*');
  });

  it('clicking forward asks a cross-origin embedded page to step forward through its own history', () => {
    const { container } = renderTab();
    const post = crossOriginFrame(container.querySelector('iframe') as HTMLIFrameElement);
    fireEvent.click(container.querySelector('.page-forward') as Element);
    expect(post).toHaveBeenCalledWith({ source: 'janissary-page-history', step: 'forward' }, '*');
  });

  it('keeps the same frame when the address change came from the embedded page itself', () => {
    const { container, rerender, capabilities } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    relayFromFrame(iframe, 'https://slashdot.org/story/1');
    rerender(<PageTab payload={makePage({ url: 'https://slashdot.org/story/1' })} capabilities={capabilities} />);
    expect(container.querySelector('iframe')).toBe(iframe);
    expect(container.querySelector('.page-url')?.textContent).toBe('https://slashdot.org/story/1');
  });

  it('loads a typed address into a fresh frame', () => {
    const { container, rerender, capabilities } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    rerender(<PageTab payload={makePage({ url: 'https://example.com/' })} capabilities={capabilities} />);
    const fresh = container.querySelector('iframe') as HTMLIFrameElement;
    expect(fresh).not.toBe(iframe);
    expect(fresh.src).toBe('https://example.com/');
  });

  it('clicking reload keeps the iframe pointed at the same URL', () => {
    const { container } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    fireEvent.click(container.querySelector('.page-reload') as Element);
    expect(container.querySelector('iframe')?.src).toBe('https://slashdot.org/');
  });

  it('clicking reload re-fetches the address the embedded page has navigated to', () => {
    const { container, rerender, capabilities } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    relayFromFrame(iframe, 'https://slashdot.org/story/1');
    rerender(<PageTab payload={makePage({ url: 'https://slashdot.org/story/1' })} capabilities={capabilities} />);
    fireEvent.click(container.querySelector('.page-reload') as Element);
    const fresh = container.querySelector('iframe') as HTMLIFrameElement;
    expect(fresh).not.toBe(iframe);
    expect(fresh.src).toBe('https://slashdot.org/story/1');
  });

  it('double-clicking the URL enters edit mode with the current address prefilled', () => {
    const { container } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    fireEvent.doubleClick(container.querySelector('.page-url') as Element);
    const input = container.querySelector('.page-url-input') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe('https://slashdot.org/');
  });

  it('pressing Enter commits the new address through the navigate intent', () => {
    const { container, intent } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    fireEvent.doubleClick(container.querySelector('.page-url') as Element);
    const input = container.querySelector('.page-url-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'example.com' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(intent).toHaveBeenCalledWith('navigate', { url: 'example.com' });
  });

  it('pressing Escape cancels without navigating', () => {
    const { container, intent } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    fireEvent.doubleClick(container.querySelector('.page-url') as Element);
    const input = container.querySelector('.page-url-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'example.com' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(container.querySelector('.page-url-input')).toBeNull();
    expect(intent).not.toHaveBeenCalled();
  });

  it('relays the embedded page content and its live address through the sync intent', () => {
    const { container, intent } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    act(() => {
      globalThis.dispatchEvent(new MessageEvent('message', {
        data: { source: 'janissary-page-content', url: 'https://slashdot.org/story/1', text: 'story text' },
        source: iframe.contentWindow,
      }));
    });
    expect(intent).toHaveBeenCalledWith('sync', {
      url: 'https://slashdot.org/story/1', text: 'story text',
    });
  });

  it('closes the tab when the browser tries to close the window over an active page', () => {
    const close = vi.fn();
    renderTab(makePage(), { close });
    act(() => { globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true })); });
    expect(close).toHaveBeenCalledOnce();
  });

  it('leaves a browser-level close alone while the page tab is not the visible one', () => {
    const close = vi.fn();
    renderTab(makePage(), { active: false, close });
    act(() => { globalThis.dispatchEvent(new Event('beforeunload', { cancelable: true })); });
    expect(close).not.toHaveBeenCalled();
  });
});

describe('PageTab Cmd+R', () => {
  function requestReload(source: Window | null, marker = 'janissary-page-reload') {
    act(() => {
      globalThis.dispatchEvent(new MessageEvent('message', { data: { source: marker }, source }));
    });
  }

  it('reloads the page when the shortcut is pressed in the tab\'s own controls', () => {
    const { container, chords, close } = renderTab(makePage({ url: 'https://slashdot.org/' }));
    const before = container.querySelector('iframe');

    act(() => { expect(chords.run('meta+r', 'page')).toBe(true); });

    const after = container.querySelector('iframe');
    expect(after).not.toBe(before);
    expect(after?.src).toBe('https://slashdot.org/');
    expect(close).not.toHaveBeenCalled();
  });

  it('leaves the shortcut alone while the page tab is not the active one', () => {
    const { chords } = renderTab(makePage(), { active: false });
    expect(chords.run('meta+r', 'page')).toBe(false);
  });

  it('reloads and refocuses the page when the shortcut is pressed inside it', () => {
    const { container } = renderTab();
    const before = container.querySelector('iframe')!;

    requestReload(before.contentWindow);

    const after = container.querySelector('iframe');
    expect(after).not.toBe(before);
    expect(document.activeElement).toBe(after);
  });

  it('reloads the whole page when the shortcut is pressed in a frame nested inside it', () => {
    const { container } = renderTab(makePage({ url: 'about:blank' }));
    const before = container.querySelector('iframe')!;
    const nested = before.contentDocument!.createElement('iframe');
    before.contentDocument!.body.append(nested);

    requestReload(nested.contentWindow);

    expect(container.querySelector('iframe')).not.toBe(before);
  });

  it('ignores a request from another window and a message that is not a request', () => {
    const { container } = renderTab();
    const before = container.querySelector('iframe')!;
    const other = document.createElement('iframe');
    container.append(other);

    requestReload(other.contentWindow);
    requestReload(globalThis.window);
    requestReload(before.contentWindow, 'something-else');

    expect(container.querySelector('iframe')).toBe(before);
  });
});

describe('PageTab for a local file', () => {
  const localPage = () => makePage({ url: '/open/7', domain: 'coverage.html', path: '/work/coverage.html' });

  afterEach(() => { vi.unstubAllGlobals(); });

  function stubFetch(respond: () => Response) {
    const fetchMock = vi.fn(async (_input: string, _init?: RequestInit) => respond());
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('renders the fetched file in a sandboxed frame with no address of its own', async () => {
    const fetchMock = stubFetch(() => new Response('<h1>Coverage</h1>'));
    const { container } = renderTab(localPage());

    await waitFor(() => {
      expect(container.querySelector('iframe')?.getAttribute('srcdoc')).toBe('<h1>Coverage</h1>');
    });
    const iframe = container.querySelector('iframe')!;
    expect(fetchMock.mock.calls[0][0]).toBe('/open/7');
    expect(iframe.getAttribute('sandbox')).toBe('');
    expect(iframe.hasAttribute('src')).toBe(false);
    expect(iframe.title).toBe('coverage.html');
  });

  it('shows the file path in the metadata header and as the edit draft', () => {
    stubFetch(() => new Response(''));
    const { container } = renderTab(localPage());

    expect(container.querySelector('.page-url')?.textContent).toBe('/work/coverage.html');
    fireEvent.doubleClick(container.querySelector('.page-url') as Element);
    expect((container.querySelector('.page-url-input') as HTMLInputElement).value).toBe('/work/coverage.html');
  });

  it('fetches the file again on reload', async () => {
    let body = 'first';
    const fetchMock = stubFetch(() => new Response(body));
    const { container } = renderTab(localPage());
    await waitFor(() => {
      expect(container.querySelector('iframe')?.getAttribute('srcdoc')).toBe('first');
    });

    body = 'second';
    fireEvent.click(container.querySelector('.page-reload') as Element);

    await waitFor(() => {
      expect(container.querySelector('iframe')?.getAttribute('srcdoc')).toBe('second');
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a file that could not be loaded', async () => {
    stubFetch(() => new Response('forbidden', { status: 403 }));
    const { container } = renderTab(localPage());

    await waitFor(() => {
      expect(container.querySelector('.page-load-failed')?.textContent).toBe('Failed to load coverage.html');
    });
    expect(container.querySelector('iframe')).toBeNull();
  });
});
