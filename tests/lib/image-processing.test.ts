import { describe, it, expect, beforeAll, beforeEach, afterEach, mock } from 'bun:test';

import {
  extractIconColour,
  generatePhotoBlurhash,
  attachPhotoBlurhashes,
} from '@/lib/image-processing.js';
import type { BuildCacheData, PhotoPackItem, PhotoEntry } from '@/types.js';
import { countingLimiter, makePng, mockFetch, silenceConsole } from '../helpers.js';

const noLimit = <T>(fn: () => Promise<T>) => fn();

function emptyCache(): BuildCacheData {
  return { gitHistory: {}, colorCache: {}, photoBlurhashCache: {} };
}

let png: Buffer;

beforeAll(async () => {
  png = await makePng([200, 40, 40]);
});

beforeEach(() => {
  silenceConsole();
});

afterEach(() => {
  mock.restore();
});

describe('extractIconColour', () => {
  it('should compute and cache the average colour of an icon', async () => {
    mockFetch(() => new Response(png));
    const cache = emptyCache();

    const result = await extractIconColour('https://x/icon.png', cache);

    expect(result?.colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(result?.isDark).toBe(!result?.isLight);
    expect(cache.colorCache['https://x/icon.png']).toEqual(result!);
  });

  it('should return the cached colour without fetching', async () => {
    const fetchSpy = mockFetch(() => new Response(png));
    const cache = emptyCache();
    cache.colorCache['https://x/icon.png'] = { colour: '#123456', isDark: true, isLight: false };

    expect(await extractIconColour('https://x/icon.png', cache)).toEqual({
      colour: '#123456',
      isDark: true,
      isLight: false,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should return null when the icon cannot be read', async () => {
    mockFetch(() => new Response('not an image'));
    const cache = emptyCache();

    expect(await extractIconColour('https://x/bad.png', cache)).toBeNull();
    expect(cache.colorCache['https://x/bad.png']).toBeUndefined();
  });
});

describe('generatePhotoBlurhash', () => {
  it('should generate and cache a blurhash for a photo', async () => {
    mockFetch(() => new Response(png));
    const cache = emptyCache();
    const hash = await generatePhotoBlurhash('https://x/p.png', 'fh', cache, noLimit);

    expect(typeof hash).toBe('string');
    expect(hash!.length).toBeGreaterThan(6);
    expect(cache.photoBlurhashCache['https://x/p.png']).toMatchObject({
      blurhash: hash!,
      fileHash: 'fh',
    });
  });

  it('should reuse the cached blurhash when the pack file is unchanged', async () => {
    const fetchSpy = mockFetch(() => new Response(png));
    const cache = emptyCache();

    cache.photoBlurhashCache['https://x/p.png'] = {
      blurhash: 'CACHED',
      cachedAt: 0,
      fileHash: 'fh',
    };

    expect(await generatePhotoBlurhash('https://x/p.png', 'fh', cache, noLimit)).toBe('CACHED');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should regenerate when the pack file changed', async () => {
    mockFetch(() => new Response(png));
    const cache = emptyCache();
    cache.photoBlurhashCache['https://x/p.png'] = { blurhash: 'OLD', cachedAt: 0, fileHash: 'old' };

    const hash = await generatePhotoBlurhash('https://x/p.png', 'new', cache, noLimit);

    expect(hash).not.toBe('OLD');
    expect(cache.photoBlurhashCache['https://x/p.png'].fileHash).toBe('new');
  });

  it('should return null for a non-OK response', async () => {
    mockFetch(() => new Response('missing', { status: 404 }));

    expect(await generatePhotoBlurhash('https://x/p.png', 'fh', emptyCache(), noLimit)).toBeNull();
    expect(console.warn).toHaveBeenCalledWith('Failed to fetch photo: https://x/p.png (404)');
  });

  it('should return null on a timeout', async () => {
    mockFetch(() => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    });

    expect(await generatePhotoBlurhash('https://x/p.png', 'fh', emptyCache(), noLimit)).toBeNull();
    expect(console.warn).toHaveBeenCalledWith('Timeout fetching photo: https://x/p.png');
  });

  it('should return null when the image is unreadable or fetch throws a non-Error', async () => {
    mockFetch(() => new Response('not an image'));
    expect(await generatePhotoBlurhash('https://x/a.png', 'fh', emptyCache(), noLimit)).toBeNull();

    mockFetch(() => {
      throw 'boom';
    });

    expect(await generatePhotoBlurhash('https://x/b.png', 'fh', emptyCache(), noLimit)).toBeNull();
    expect(console.warn).toHaveBeenCalledWith('Error processing photo https://x/b.png:', 'boom');
  });

  it('should run the work through the provided limiter', async () => {
    mockFetch(() => new Response(png));
    const limiter = countingLimiter();

    await generatePhotoBlurhash('https://x/p.png', 'fh', emptyCache(), limiter);

    expect(limiter.calls).toBe(1);
  });
});

describe('attachPhotoBlurhashes', () => {
  it('should attach blurhashes to object photos and count string photos too', async () => {
    mockFetch((url) =>
      url.includes('broken') ? new Response('', { status: 500 }) : new Response(png),
    );

    const pack = {
      photos: [
        { url: { default: 'https://x/a.png' } },
        'https://x/b.png',
        { url: { default: 'https://x/broken.png' } },
        { url: {} },
        null,
      ],
    } as unknown as PhotoPackItem;

    const count = await attachPhotoBlurhashes(pack, 'fh', emptyCache(), noLimit);

    expect(count).toBe(2);
    const photos = pack.photos as Array<PhotoEntry | string | null>;

    expect((photos[0] as PhotoEntry).blur_hash).toBeString();
    expect(photos[1]).toBe('https://x/b.png');
    expect((photos[2] as PhotoEntry).blur_hash).toBeUndefined();
    expect((photos[3] as PhotoEntry).blur_hash).toBeUndefined();
  });
});
