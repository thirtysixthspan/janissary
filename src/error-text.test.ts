import { describe, it, expect } from 'vitest';
import { errorCode, errorFirstLine, errorText, hasErrorCode } from './error-text.js';

class ParseFailure extends Error {}

describe('errorText', () => {
  it('returns the message of an Error', () => {
    expect(errorText(new Error('boom'))).toBe('boom');
  });

  it('returns the message of an Error subclass', () => {
    expect(errorText(new ParseFailure('bad token'))).toBe('bad token');
  });

  it('returns the empty message of an Error that carries none', () => {
    const blank = new Error('placeholder');
    blank.message = '';
    expect(errorText(blank)).toBe('');
  });

  it('returns a thrown string unchanged', () => {
    expect(errorText('not an error')).toBe('not an error');
  });

  it('stringifies a thrown object', () => {
    expect(errorText({ toString: () => 'custom failure' })).toBe('custom failure');
  });

  it('stringifies a thrown number', () => {
    expect(errorText(42)).toBe('42');
  });

  it('stringifies undefined and null', () => {
    expect(errorText(undefined)).toBe('undefined');
    expect(errorText(null)).toBe('null');
  });
});

describe('hasErrorCode', () => {
  it('answers true for a matching code', () => {
    const error = Object.assign(new Error('missing'), { code: 'ENOENT' });
    expect(hasErrorCode(error, 'ENOENT')).toBe(true);
  });

  it('answers true for a numeric code, without matching its string form', () => {
    const error = Object.assign(new Error('exited'), { code: 1 });
    expect(hasErrorCode(error, 1)).toBe(true);
    expect(hasErrorCode(error, '1')).toBe(false);
  });

  it('answers false for a different code', () => {
    const error = Object.assign(new Error('denied'), { code: 'EACCES' });
    expect(hasErrorCode(error, 'ENOENT')).toBe(false);
  });

  it('answers false for a codeless object', () => {
    expect(hasErrorCode(new Error('boom'), 'ENOENT')).toBe(false);
    expect(hasErrorCode({}, 'ENOENT')).toBe(false);
  });

  it('answers false rather than throwing for a non-object thrown value', () => {
    expect(hasErrorCode('ENOENT', 'ENOENT')).toBe(false);
    expect(hasErrorCode(42, 'ENOENT')).toBe(false);
    expect(hasErrorCode(null, 'ENOENT')).toBe(false);
    expect(hasErrorCode(undefined, 'ENOENT')).toBe(false);
  });
});

describe('errorCode', () => {
  it('returns a string code verbatim', () => {
    const error = Object.assign(new Error('bad args'), { code: 'ERR_PARSE_ARGS_UNKNOWN_OPTION' });
    expect(errorCode(error)).toBe('ERR_PARSE_ARGS_UNKNOWN_OPTION');
  });

  it('returns undefined for a non-string code', () => {
    const error = Object.assign(new Error('exited'), { code: 1 });
    expect(errorCode(error)).toBeUndefined();
  });

  it('returns undefined for a codeless object', () => {
    expect(errorCode(new Error('boom'))).toBeUndefined();
    expect(errorCode({})).toBeUndefined();
  });

  it('returns undefined rather than throwing for a non-object thrown value', () => {
    expect(errorCode('ENOENT')).toBeUndefined();
    expect(errorCode(null)).toBeUndefined();
    expect(errorCode(undefined)).toBeUndefined();
  });
});

describe('errorFirstLine', () => {
  it('returns the supplied fallback for a blank error', () => {
    expect(errorFirstLine(new Error(' '.repeat(3)), 'provider request failed')).toBe('provider request failed');
    expect(errorFirstLine(' '.repeat(3), 'provider request failed')).toBe('provider request failed');
  });

  it('keeps the default fallback when none is supplied', () => {
    expect(errorFirstLine(new Error(' '.repeat(3)))).toBe('Unknown failure');
  });
});
