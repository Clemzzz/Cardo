import { describe, it, expect } from 'vitest';
import { resolveRoute } from '../../src/router';

describe('resolveRoute', () => {
  it('routes root and unknown paths to home', () => {
    expect(resolveRoute('/')).toBe('home');
    expect(resolveRoute('')).toBe('home');
    expect(resolveRoute('/unknown')).toBe('home');
  });

  it('routes /editor with or without trailing slash to editor', () => {
    expect(resolveRoute('/editor')).toBe('editor');
    expect(resolveRoute('/editor/')).toBe('editor');
  });
});
