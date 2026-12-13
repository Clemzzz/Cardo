import { describe, it, expect } from 'vitest';
import { resolveRoute } from '../../src/router';

describe('resolveRoute', () => {
  it('routes root, /start, and unknown paths to start', () => {
    expect(resolveRoute('/')).toBe('start');
    expect(resolveRoute('')).toBe('start');
    expect(resolveRoute('/start')).toBe('start');
    expect(resolveRoute('/start/')).toBe('start');
    expect(resolveRoute('/unknown')).toBe('start');
  });

  it('routes /editor with or without trailing slash to editor', () => {
    expect(resolveRoute('/editor')).toBe('editor');
    expect(resolveRoute('/editor/')).toBe('editor');
  });
});
