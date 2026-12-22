import { describe, it, expect } from 'vitest';
import { detectOpencodePermissionGate, opencodePermissionPromptIdentity, OPENCODE_APPROVAL_KEYSTROKE } from './opencode-permission-gate.js';

// The external-directory prompt as reported from opencode 1.18 (see the plan's Goal section).
const EXTERNAL_DIRECTORY = [
  '  ┃',
  '  ┃  △ Permission required',
  '  ┃    ← Access external directory /Users/someone/dev/janissary/.janissary/workspace/opencode/web/src/',
  '  ┃      pickers',
  '  ┃',
  '  ┃  Patterns',
  '  ┃',
  '  ┃  - /Users/someone/dev/janissary/.janissary/workspace/opencode/web/src/pickers/*',
  '  ┃',
  '  ┃',
  '  ┃   Allow once   Allow always   Reject                              ctrl+f fullscreen  ⇆ select  enter confirm',
  '  ┃',
].join('\n');

// A request offering no persistent choice: only `Allow once` and `Reject`.
const NO_ALWAYS_OPTION = [
  '  ┃  △ Permission required',
  '  ┃    $ rm -rf ./temp/scratch',
  '  ┃',
  '  ┃   Allow once   Reject                                         ⇆ select  enter confirm',
].join('\n');

// A narrow terminal wraps the hints onto their own line below the options.
const WRAPPED_FOOTER = [
  '┃  △ Permission required',
  '┃    ← Edit src/index.ts',
  '┃',
  '┃   Allow once   Allow always   Reject',
  '┃   ⇆ select  enter confirm',
].join('\n');

// The same external-directory prompt as opencode draws it beside its own sidebar, which takes the
// right of the screen and squeezes the permission panel until opencode truncates the hint footer
// that trails the option row — `enter confirm` arrives as `enter conf`. Copied from the screen in
// product/backlog/issues.md, where a sidebar makes auto-approve stop clearing the prompt.
const SIDEBAR_TRUNCATED_HINT = [
  '  ┃                                                                                [ ] Implement the issue changes and',
  '  ┃  △ Permission required                                                             update relevant specs',
  '  ┃    ← Access external directory /Users/someone/dev/janissary/web/src                 [ ] Run the required diff-scoped',
  '  ┃                                                                                    checks and report results',
  '  ┃  Patterns',
  '  ┃',
  '  ┃  - /Users/someone/dev/janissary/web/src/*',
  '  ┃                                                                                /Users/someone/dev/janissary/.janissary/workspace/',
  '  ┃                                                                                opencode:feat-shell-tab',
  '  ┃   Allow once   Allow always   Reject  ctrl+f fullscreen  ⇆ select  enter conf',
  '  ┃                                                                                • OpenCode 1.18.32',
].join('\n');

// The same prompt at a width wide enough for the whole hint to survive the sidebar, where the only
// thing a sidebar costs the panel is the title row's exact text: opencode paints the sidebar into
// the same screen rows, so that row carries the sidebar's text beside the title.
const SIDEBAR_WHOLE_HINT = [
  '┃                                                                                        [ ] Drain: address dispatched line',
  '  ┃  △ Permission required                                                                 to answering tab (finding 4)',
  '  ┃    ← Access external directory /Users/someone/dev/janissary/.janissary/workspace/agent/opencode       [ ] Drain: chord claim from wire',
  '  ┃                                                                                       view (finding 5)',
  '  ┃  Patterns                                                                               [ ] Drain: adopt/release every',
  '  ┃                                                                                       spawned terminal (finding 6)',
  '  ┃  - /Users/someone/dev/janissary/.janissary/workspace/agent/opencode/*',
  '  ┃                                                                                        /Users/someone/dev/janissary/.janissary/workspace/',
  '  ┃                                                                                        agent:feat-shell-tab',
  '  ┃   Allow once   Allow always   Reject               ctrl+f fullscreen  ⇆ select  enter confirm',
  '  ┃                                                                                        • OpenCode 1.18.32',
].join('\n');

// The same prompt with the hint clipped past the confirm hint entirely, as a narrower panel leaves
// only the select hint of the trailing group.
const SIDEBAR_HINT_CLIPPED_TO_SELECT = [
  '  ┃  △ Permission required',
  '  ┃    ← Edit src/index.ts',
  '  ┃',
  '  ┃   Allow once   Allow always   Reject  ⇆ select',
].join('\n');

const BORDERLESS = [
  '△ Permission required',
  '  ← Access external directory /tmp',
  'Allow once   Allow always   Reject   ⇆ select  enter confirm',
].join('\n');

// opencode's built-in Web Search provider question, as reported in product/backlog/issues.md.
const WEB_SEARCH = [
  '  ┃  Web Search',
  '  ┃',
  '  ┃  Allow OpenCode to search the web for up-to-date information?',
  '  ┃',
  '  ┃  1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish',
  '  ┃  2. Choose another provider',
  '  ┃  3. Disable web search',
  '  ┃',
  '  ┃  ↑↓ select  enter submit  esc dismiss',
].join('\n');

// The same question beside opencode's sidebar: the sidebar's text rides on the title and
// question rows, and the narrowed panel clips the submit hint to `enter subm`.
const WEB_SEARCH_SIDEBAR_TRUNCATED_HINT = [
  '  ┃  Web Search                                                        [ ] sidebar text',
  '  ┃  Allow OpenCode to search the web for up-to-date information?      more sidebar',
  '  ┃  1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish',
  '  ┃  2. Choose another provider',
  '  ┃  3. Disable web search',
  '  ┃  ↑↓ select  enter subm',
].join('\n');

// The same question with the hint clipped back to the select hint that leads it.
const WEB_SEARCH_HINT_CLIPPED_TO_SELECT = [
  '┃  Web Search',
  '┃  Allow OpenCode to search the web for up-to-date information?',
  '┃  1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish',
  '┃  2. Choose another provider',
  '┃  3. Disable web search',
  '┃  ↑↓ select',
].join('\n');

const WEB_SEARCH_BORDERLESS = [
  'Web Search',
  'Allow OpenCode to search the web for up-to-date information?',
  '1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish',
  '2. Choose another provider',
  '3. Disable web search',
  '↑↓ select  enter submit  esc dismiss',
].join('\n');

describe('detectOpencodePermissionGate', () => {
  it('matches the reported external-directory prompt', () => {
    expect(detectOpencodePermissionGate(EXTERNAL_DIRECTORY)).toBe(true);
  });

  it('matches a prompt that offers no Allow always option', () => {
    expect(detectOpencodePermissionGate(NO_ALWAYS_OPTION)).toBe(true);
  });

  it('matches a prompt whose confirm footer wraps below the options', () => {
    expect(detectOpencodePermissionGate(WRAPPED_FOOTER)).toBe(true);
  });

  it('matches a prompt rendered without the panel border', () => {
    expect(detectOpencodePermissionGate(BORDERLESS)).toBe(true);
  });

  it('matches a prompt whose title row also carries the sidebar’s text', () => {
    expect(detectOpencodePermissionGate(SIDEBAR_WHOLE_HINT)).toBe(true);
  });

  it('matches a prompt whose hint footer is truncated by opencode’s sidebar', () => {
    expect(detectOpencodePermissionGate(SIDEBAR_TRUNCATED_HINT)).toBe(true);
  });

  it('matches a prompt whose hint footer is clipped before the confirm hint', () => {
    expect(detectOpencodePermissionGate(SIDEBAR_HINT_CLIPPED_TO_SELECT)).toBe(true);
  });

  it('does not match ordinary output', () => {
    expect(detectOpencodePermissionGate('Thinking…\n  Read src/index.ts\n  esc interrupt')).toBe(false);
  });

  it('does not match the title without an option row', () => {
    expect(detectOpencodePermissionGate(['┃  △ Permission required', '┃    ← Edit src/index.ts'].join('\n'))).toBe(false);
  });

  it('does not match an option row without the confirm footer', () => {
    const noFooter = ['┃  △ Permission required', '┃   Allow once   Allow always   Reject'].join('\n');
    expect(detectOpencodePermissionGate(noFooter)).toBe(false);
  });

  it('does not match a confirm footer that sits above the option row', () => {
    const footerFirst = ['┃  △ Permission required', '┃   ⇆ select  enter confirm', '┃   Allow once   Reject'].join('\n');
    expect(detectOpencodePermissionGate(footerFirst)).toBe(false);
  });

  it('does not match an option row above the title', () => {
    const optionsFirst = ['┃   Allow once   Reject   enter confirm', '┃  △ Permission required'].join('\n');
    expect(detectOpencodePermissionGate(optionsFirst)).toBe(false);
  });

  it('does not match the Always allow confirmation stage', () => {
    const alwaysStage = [
      '┃  △ Always allow',
      '┃    This will allow the patterns until opencode is restarted',
      '┃   Confirm   Cancel                                            ⇆ select  enter confirm',
    ].join('\n');
    expect(detectOpencodePermissionGate(alwaysStage)).toBe(false);
  });

  it('does not match prose that mentions a required permission', () => {
    const prose = 'The tool said: △ Permission required for this path.\nAllow once or Reject it, then press enter confirm.';
    expect(detectOpencodePermissionGate(prose)).toBe(false);
  });

  it('matches the reported Web Search question', () => {
    expect(detectOpencodePermissionGate(WEB_SEARCH)).toBe(true);
  });

  it('matches a Web Search question whose title row also carries the sidebar’s text and whose submit hint is truncated', () => {
    expect(detectOpencodePermissionGate(WEB_SEARCH_SIDEBAR_TRUNCATED_HINT)).toBe(true);
  });

  it('matches a Web Search question whose submit hint is clipped before the submit hint', () => {
    expect(detectOpencodePermissionGate(WEB_SEARCH_HINT_CLIPPED_TO_SELECT)).toBe(true);
  });

  it('matches a Web Search question rendered without the panel border', () => {
    expect(detectOpencodePermissionGate(WEB_SEARCH_BORDERLESS)).toBe(true);
  });

  it('does not match a different question panel with the same shape', () => {
    const other = [
      '┃  Framework',
      '┃  Which framework should OpenCode use?',
      '┃  1. React',
      '┃  2. Vue',
      '┃  ↑↓ select  enter submit  esc dismiss',
    ].join('\n');
    expect(detectOpencodePermissionGate(other)).toBe(false);
  });

  it('does not match the Web Search question without the third option', () => {
    const noThird = [
      '┃  Web Search',
      '┃  Allow OpenCode to search the web for up-to-date information?',
      '┃  1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish',
      '┃  2. Choose another provider',
      '┃  ↑↓ select  enter submit  esc dismiss',
    ].join('\n');
    expect(detectOpencodePermissionGate(noThird)).toBe(false);
  });

  it('does not match a submit footer that sits above the Web Search options', () => {
    const footerFirst = [
      '┃  Web Search',
      '┃  Allow OpenCode to search the web for up-to-date information?',
      '┃  ↑↓ select  enter submit  esc dismiss',
      '┃  1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish',
      '┃  2. Choose another provider',
      '┃  3. Disable web search',
    ].join('\n');
    expect(detectOpencodePermissionGate(footerFirst)).toBe(false);
  });

  it('does not match prose that mentions the Web Search question', () => {
    const prose = 'The panel asked about Web Search: Allow OpenCode to search the web via Exa? Press enter submit.';
    expect(detectOpencodePermissionGate(prose)).toBe(false);
  });
});

describe('opencodePermissionPromptIdentity', () => {
  const spaced = (detail: string, sidebar: string) => [
    '  ┃  △ Permission required                                  ' + sidebar,
    '  ┃    $ printf "%s        %s" left ' + detail,
    '  ┃                                                         ' + sidebar,
    '  ┃   Allow once   Allow always   Reject   ⇆ select  enter confirm',
  ].join('\n');

  it('keeps a request detail that follows a run of eight spaces', () => {
    expect(opencodePermissionPromptIdentity(spaced('first.txt', '[ ] todo'))).not.toBe(
      opencodePermissionPromptIdentity(spaced('second.txt', '[ ] todo')),
    );
    expect(opencodePermissionPromptIdentity(spaced('first.txt', '[ ] todo'))).toContain('$ printf "%s        %s" left first.txt');
  });

  it('ignores the sidebar beside the panel', () => {
    expect(opencodePermissionPromptIdentity(spaced('first.txt', '[ ] todo'))).toBe(
      opencodePermissionPromptIdentity(spaced('first.txt', '[x] done and more')),
    );
  });

  it('crops the sidebar from a captured sidebar layout', () => {
    expect(opencodePermissionPromptIdentity(SIDEBAR_TRUNCATED_HINT)).toBe(
      [
        '△ Permission required',
        '← Access external directory /Users/someone/dev/janissary/web/src',
        'Patterns',
        '- /Users/someone/dev/janissary/web/src/*',
        'Allow once   Allow always   Reject',
      ].join('\n'),
    );
  });

  it('identifies the Web Search question by its rows', () => {
    expect(opencodePermissionPromptIdentity(WEB_SEARCH)).toBe(
      [
        'Web Search',
        'Allow OpenCode to search the web for up-to-date information?',
        '1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish',
        '2. Choose another provider',
        '3. Disable web search',
      ].join('\n'),
    );
  });

  it('is empty without a prompt', () => {
    expect(opencodePermissionPromptIdentity('just some opencode output')).toBe('');
  });
});

describe('OPENCODE_APPROVAL_KEYSTROKE', () => {
  it('is a carriage return, confirming the highlighted Allow once option', () => {
    expect(OPENCODE_APPROVAL_KEYSTROKE).toBe('\r');
  });
});
