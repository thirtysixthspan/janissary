import { describe, expect, it } from 'vitest';
import { normalizedTarget, translatePath, unquote } from './translate-path.js';

describe('translatePath', () => {
  it('drops the query and fragment, decodes, and skips . and .. segments', () => {
    expect(translatePath('/a/./b/../c%20d.txt?x=1#y')).toEqual({ words: ['a', 'c d.txt'], trailingSlash: false, refused: false });
    expect(translatePath('/../../etc/passwd').words).toEqual(['etc', 'passwd']);
  });

  it('keeps a trailing slash', () => {
    expect(translatePath('/sub/').trailingSlash).toBe(true);
  });

  it('refuses dot-names anywhere, decoded or not', () => {
    expect(translatePath('/.env').refused).toBe(true);
    expect(translatePath('/sub/.hidden/page.html').refused).toBe(true);
    expect(translatePath('/%2Egit/config').refused).toBe(true);
    expect(translatePath('/a%00b').refused).toBe(true);
  });
});

describe('unquote', () => {
  it('keeps a malformed escape rather than throwing', () => {
    expect(unquote('/a%zz%41')).toBe('/a%zzA');
    expect(unquote('/%E2%82%AC')).toBe('/€');
  });
});

describe('normalizedTarget', () => {
  it('reduces leading slashes to one', () => {
    expect(normalizedTarget('//evil.example/x')).toBe('/evil.example/x');
    expect(normalizedTarget('/x')).toBe('/x');
  });
});
