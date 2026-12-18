import { describe, it, expect, spyOn, beforeEach, afterEach, mock } from 'bun:test';
import fs from 'node:fs/promises';

import { BuildCache } from '@/cache.js';
import { CACHE_CONFIG } from '@/config.js';

describe('BuildCache.save', () => {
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

  it('should write the cache to disk', async () => {
    cache.set('photo_packs/nature', {
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      contentHash: 'abc123',
      cachedAt: Date.now(),
    });

    await cache.save();

    expect(fs.writeFile).toHaveBeenCalledTimes(1);
    const [, json] = (fs.writeFile as unknown as ReturnType<typeof mock>).mock.calls[0];
    const written = JSON.parse(json);
    expect(written.entries['photo_packs/nature']).toBeDefined();
  });

  it('should purge expired entries before writing', async () => {
    const dateSpy = spyOn(Date, 'now');

    dateSpy.mockReturnValue(0);
    cache.set('photo_packs/old', {
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
      contentHash: 'old_hash',
      cachedAt: 0,
    });

    dateSpy.mockReturnValue(CACHE_CONFIG.MAX_AGE_MS + 1);
    cache.set('photo_packs/new', {
      created_at: '2025-01-02T00:00:00Z',
      updated_at: '2025-01-02T00:00:00Z',
      contentHash: 'new_hash',
      cachedAt: CACHE_CONFIG.MAX_AGE_MS + 1,
    });

    await cache.save();

    const [, json] = (fs.writeFile as unknown as ReturnType<typeof mock>).mock.calls[0];
    const written = JSON.parse(json);
    expect(written.entries['photo_packs/old']).toBeUndefined();
    expect(written.entries['photo_packs/new']).toBeDefined();

    dateSpy.mockRestore();
  });

  it('should handle write failures gracefully', async () => {
    spyOn(fs, 'writeFile').mockRejectedValue(new Error('Disk full'));

    expect(await cache.save()).toBeUndefined();
  });
});
