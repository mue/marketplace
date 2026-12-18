import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { writeFileSync } from 'node:fs';

import type { SimpleGit } from 'simple-git';

import { computeFileHash, fetchGitHistory } from '@/lib/git-history.js';

import type { BuildCacheData } from '@/types.js';
import { fakeGit, silenceConsole, useTempDir } from '../helpers.js';

useTempDir();

function emptyCache(): BuildCacheData {
  return { gitHistory: {}, colorCache: {}, photoBlurhashCache: {} };
}

describe('computeFileHash', () => {
  it('should return a 16-character hex hash that changes with content', async () => {
    writeFileSync('a.json', '{"a":1}');

    const first = await computeFileHash('a.json');
    expect(first).toMatch(/^[a-f0-9]{16}$/);

    expect(await computeFileHash('a.json')).toBe(first);

    writeFileSync('a.json', '{"a":2}');
    expect(await computeFileHash('a.json')).not.toBe(first);
  });
});

describe('fetchGitHistory', () => {
  beforeEach(() => {
    silenceConsole();
    writeFileSync('one.json', '1');
    writeFileSync('two.json', '2');
  });

  afterEach(() => {
    mock.restore();
  });

  it('should use the oldest commit as created_at and the newest as updated_at', async () => {
    const cache = emptyCache();
    const git = fakeGit({
      'one.json': ['2025-03-01T00:00:00Z', '2025-02-01T00:00:00Z', '2025-01-01T00:00:00Z'],
    });

    const result = await fetchGitHistory(['one.json'], cache, git);

    expect(result.get('one.json')).toEqual({
      created_at: '2025-01-01T00:00:00.000Z',
      updated_at: '2025-03-01T00:00:00.000Z',
    });
    expect(cache.gitHistory['one.json']).toEqual({
      created_at: '2025-01-01T00:00:00.000Z',
      updated_at: '2025-03-01T00:00:00.000Z',
      contentHash: await computeFileHash('one.json'),
    });
  });

  it('should serve unchanged files from the cache without calling git', async () => {
    const cache = emptyCache();
    cache.gitHistory['one.json'] = {
      created_at: 'C',
      updated_at: 'U',
      contentHash: await computeFileHash('one.json'),
    };
    const log = mock(() => Promise.reject(new Error('should not be called')));

    const result = await fetchGitHistory(['one.json'], cache, { log } as unknown as SimpleGit);

    expect(result.get('one.json')).toEqual({ created_at: 'C', updated_at: 'U' });
    expect(log).not.toHaveBeenCalled();
  });

  it('should refetch files whose content hash changed', async () => {
    const cache = emptyCache();
    cache.gitHistory['one.json'] = { created_at: 'C', updated_at: 'U', contentHash: 'stale' };

    const git = fakeGit({ 'one.json': ['2025-01-01T00:00:00Z'] });
    const result = await fetchGitHistory(['one.json'], cache, git);

    expect(result.get('one.json')?.created_at).toBe('2025-01-01T00:00:00.000Z');
  });

  it('should skip files whose git log fails, keeping the others', async () => {
    const cache = emptyCache();

    const git = fakeGit({ 'two.json': ['2025-01-01T00:00:00Z'] });
    const result = await fetchGitHistory(['one.json', 'two.json'], cache, git);

    expect(result.has('one.json')).toBe(false);
    expect(result.has('two.json')).toBe(true);
    expect(cache.gitHistory['one.json']).toBeUndefined();
  });

  it('should skip files with no commits', async () => {
    const git = {
      log: async () => ({ all: [], latest: null, total: 0 }),
    } as unknown as SimpleGit;

    const result = await fetchGitHistory(['one.json'], emptyCache(), git);

    expect(result.size).toBe(0);
  });

  it('should return what it has when git throws outright', async () => {
    const git = {
      log: () => {
        throw new Error('git missing');
      },
    } as unknown as SimpleGit;

    const result = await fetchGitHistory(['one.json'], emptyCache(), git);

    expect(result.size).toBe(0);
    expect(console.error).toHaveBeenCalled();
  });
});
