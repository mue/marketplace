import { describe, it, expect, spyOn, beforeEach, afterEach, mock } from 'bun:test';
import fs from 'node:fs/promises';

import { BuildCache } from '@/cache.js';

describe('BuildCache.load', () => {
  let cache: BuildCache;

  beforeEach(() => {
    spyOn(fs, 'mkdir').mockResolvedValue(undefined);
    spyOn(fs, 'access').mockRejectedValue(new Error('ENOENT'));
    spyOn(fs, 'readFile').mockResolvedValue('');
    spyOn(fs, 'writeFile').mockResolvedValue(undefined);

    cache = new BuildCache('1.0.0');
  });

  afterEach(() => {
    mock.restore();
  });

  it('should start with an empty cache when no file exists', async () => {
    spyOn(fs, 'access').mockRejectedValue(new Error('ENOENT'));

    await cache.load();
    expect(cache.getStats().totalEntries).toBe(0);
  });

  it('should load entries from an existing cache file', async () => {
    const now = Date.now();

    spyOn(fs, 'access').mockResolvedValue(undefined);
    spyOn(fs, 'readFile').mockResolvedValue(
      JSON.stringify({
        version: '1.0.0',
        entries: {
          'photo_packs/nature': {
            created_at: '2025-01-01T00:00:00Z',
            updated_at: '2025-01-01T00:00:00Z',
            contentHash: 'abc123',
            cachedAt: now,
          },
        },
      }),
    );

    await cache.load();

    expect(cache.getStats().totalEntries).toBe(1);
    expect(cache.get('photo_packs/nature', 'abc123')).toBeDefined();
  });

  it('should invalidate the cache when the version does not match', async () => {
    spyOn(fs, 'access').mockResolvedValue(undefined);
    spyOn(fs, 'readFile').mockResolvedValue(
      JSON.stringify({
        version: '0.9.0',
        entries: {
          'photo_packs/nature': {
            created_at: '2025-01-01T00:00:00Z',
            updated_at: '2025-01-01T00:00:00Z',
            contentHash: 'abc123',
            cachedAt: Date.now(),
          },
        },
      }),
    );

    await cache.load();

    expect(cache.getStats().totalEntries).toBe(0);
  });

  it('should handle a corrupted cache file gracefully', async () => {
    spyOn(fs, 'access').mockResolvedValue(undefined);
    spyOn(fs, 'readFile').mockResolvedValue('{ not json');

    expect(await cache.load()).toBeUndefined();
    expect(cache.getStats().totalEntries).toBe(0);
  });
});
