import { describe, it, expect, beforeAll, beforeEach, afterEach, mock } from 'bun:test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { processItem, processFolder, type ItemProcessorContext } from '@/lib/item-processor.js';
import { generateStableHash } from '@/utils.js';
import type { FolderType, PhotoEntry } from '@/types.js';
import {
  countingLimiter,
  makePng,
  mockFetch,
  rejectionOf,
  silenceConsole,
  trapExit,
  useTempDir,
} from '../helpers.js';

const tmp = useTempDir();

const noLimit = <T>(fn: () => Promise<T>) => fn();
let png: Buffer;
let fetchSpy: ReturnType<typeof mockFetch>;

function ctx(overrides: Partial<ItemProcessorContext> = {}): ItemProcessorContext {
  return {
    gitHistoryMap: new Map(),
    idRegistry: { hashes: new Map(), paths: new Set() },
    cache: { gitHistory: {}, colorCache: {}, photoBlurhashCache: {} },
    photoLimit: noLimit,
    ...overrides,
  };
}

function writeItem(folder: FolderType, name: string, content: object) {
  writeFileSync(`data/${folder}/${name}.json`, JSON.stringify(content));
}

function readDist(folder: FolderType, name: string) {
  return JSON.parse(readFileSync(`dist/${folder}/${name}.json`, 'utf8'));
}

const quotePack = {
  name: 'Quotes',
  description: 'Some quotes',
  author: 'Alice',
  language: 'en',
  keywords: ['wise'],
  quotes: [
    { quote: 'Hi', author: 'Bob' },
    { quote: 'Bye', author: 'Bob' },
  ],
};

const photoPack = {
  name: 'Photos',
  description: 'Some photos',
  author: 'Alice',
  icon_url: 'https://x/icon.png',
  photos: [{ url: { default: 'https://x/p1.png' } }, { url: { default: 'https://x/p2.png' } }],
};

beforeAll(async () => {
  png = await makePng();
});

beforeEach(() => {
  // absolute paths, so a cwd mix-up can never delete the repo's own folders
  rmSync(path.join(tmp.dir, 'data'), { recursive: true, force: true });
  rmSync(path.join(tmp.dir, 'dist'), { recursive: true, force: true });

  for (const folder of ['photo_packs', 'quote_packs', 'preset_settings', 'widgets']) {
    mkdirSync(`data/${folder}`, { recursive: true });
    mkdirSync(`dist/${folder}`, { recursive: true });
  }

  silenceConsole();
  fetchSpy = mockFetch((url) =>
    url.includes('missing') ? new Response('', { status: 404 }) : new Response(png),
  );
});

afterEach(() => {
  mock.restore();
});

describe('processItem', () => {
  it('should skip drafts', async () => {
    writeItem('quote_packs', 'draft', { ...quotePack, draft: true });

    expect(await processItem('quote_packs', 'draft.json', ctx())).toBeNull();
  });

  it('should write the item to dist with its id and canonical path, and return a summary', async () => {
    writeItem('quote_packs', 'wise', quotePack);
    const c = ctx({
      gitHistoryMap: new Map([
        ['./data/quote_packs/wise.json', { created_at: 'C', updated_at: 'U' }],
      ]),
    });

    const result = await processItem('quote_packs', 'wise.json', c);
    const id = generateStableHash('quote_packs/wise', 'Alice');

    expect(result).toMatchObject({
      name: 'wise',
      author: 'Alice',
      canonicalPath: 'quote_packs/wise',
    });

    expect(result!.summary).toMatchObject({
      name: 'wise',
      display_name: 'Quotes',
      author: 'Alice',
      language: 'en',
      keywords: ['wise'],
      in_collections: [],
      id,
      canonical_path: 'quote_packs/wise',
      type: 'quote_packs',
      item_count: 2,
      created_at: 'C',
      updated_at: 'U',
      slug: 'quotes',
      isDark: false,
      isLight: false,
    });

    expect(result!.summary.search_text).toContain('quotes');
    expect(result!.summary).not.toHaveProperty('api_enabled');
    expect(readDist('quote_packs', 'wise')).toMatchObject({
      id,
      canonical_path: 'quote_packs/wise',
      created_at: 'C',
      updated_at: 'U',
    });

    expect(c.idRegistry.paths.has('quote_packs/wise')).toBe(true);
    expect(c.idRegistry.hashes.get(id)).toBe('quote_packs/wise');
  });

  it('should fall back to the current time when there is no git history', async () => {
    writeItem('quote_packs', 'wise', quotePack);
    const before = Date.now();

    const result = await processItem('quote_packs', 'wise.json', ctx());

    expect(Date.parse(result!.summary.created_at)).toBeGreaterThanOrEqual(before);
    expect(result!.summary.updated_at).toBe(result!.summary.created_at);
  });

  it('should add the icon colour and photo blurhashes to photo packs', async () => {
    writeItem('photo_packs', 'pics', photoPack);

    const result = await processItem('photo_packs', 'pics.json', ctx());

    expect(result!.summary.colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(result!.summary.isDark || result!.summary.isLight).toBe(true);
    expect(result!.summary.item_count).toBe(2);
    expect(result!.summary).toHaveProperty('api_enabled');

    const written = readDist('photo_packs', 'pics');
    expect(written.colour).toBe(result!.summary.colour);
    written.photos.forEach((p: PhotoEntry) => expect(p.blur_hash).toBeString());
  });

  it('should still build a photo pack when its icon and photos cannot be fetched', async () => {
    writeItem('photo_packs', 'pics', {
      ...photoPack,
      icon_url: 'https://x/missing-icon.png',
      photos: [{ url: { default: 'https://x/missing.png' } }],
    });

    const result = await processItem('photo_packs', 'pics.json', ctx());

    expect(result!.summary.colour).toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith('Failed to generate any photo blurhashes for pics');
  });

  it('should not fetch photos for API-backed packs', async () => {
    writeItem('photo_packs', 'api', {
      ...photoPack,
      photos: [],
      api_enabled: true,
      api_provider: 'unsplash',
      api_endpoint: 'https://api.example.com',
      settings_schema: [{ key: 'q' }],
    });
    writeItem('photo_packs', 'imageapi', { ...photoPack, image_api: true });

    const api = await processItem('photo_packs', 'api.json', ctx());
    await processItem('photo_packs', 'imageapi.json', ctx());

    expect(api!.summary).toMatchObject({
      api_enabled: true,
      api_provider: 'unsplash',
      item_count: 0,
    });
    const photoFetches = fetchSpy.mock.calls.filter(([url]) => !(url as string).includes('icon'));
    expect(photoFetches).toHaveLength(0);
  });

  it('should report a zero item count for packs with neither photos nor quotes', async () => {
    writeItem('preset_settings', 'preset', {
      name: 'Preset',
      description: 'd',
      author: 'Alice',
      setup: { v: 1, look: { theme: 'dark' } },
    });

    const result = await processItem('preset_settings', 'preset.json', ctx());

    expect(result!.summary.item_count).toBe(0);
    expect(readDist('preset_settings', 'preset').settings).toMatchObject({ theme: 'dark' });
  });

  it('should draw the icon of a widget and publish its sample on its own', async () => {
    writeItem('widgets', 'fact', {
      $schema: '../../schema/widget.json',
      name: 'Fact',
      description: 'A fact.',
      type: 'widget',
      author: 'Alice',
      icon: 'cat',
      colour: '#223355',
      recipe: {
        v: 1,
        data: { cat: { url: 'https://catfact.ninja/fact' } },
        view: { text: '{data.cat.fact}' },
      },
      sample: { now: '2026-12-23T12:00:00Z', data: { cat: { fact: 'Cats sleep.' } } },
    });

    const result = await processItem('widgets', 'fact.json', ctx());
    const written = readDist('widgets', 'fact');

    expect(result!.summary).toMatchObject({
      type: 'widgets',
      kind: 'custom',
      icon: 'cat',
      colour: '#223355',
      item_count: 1,
      isDark: true,
    });
    expect(written.icon_url).toMatch(/\/widget_icons\/fact\.png\?v=[0-9a-f]{8}$/);
    expect(written).not.toHaveProperty('sample');
    expect(written).not.toHaveProperty('$schema');
    expect(readFileSync('dist/widget_icons/fact.png').subarray(1, 4).toString()).toBe('PNG');
    expect(readFileSync('dist/widget_samples/fact.json', 'utf8')).toContain('Cats sleep.');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('should exit when an item fails validation', async () => {
    trapExit();
    writeItem('quote_packs', 'bad', { ...quotePack, quotes: [] });

    expect(await rejectionOf(processItem('quote_packs', 'bad.json', ctx()))).toBe(
      'process.exit(1)',
    );
    expect(console.error).toHaveBeenCalledWith(
      'VALIDATION ERROR [quote_packs/bad]: Quote pack must contain at least one quote (field: quotes)',
    );
  });

  it('should exit on a duplicate path', async () => {
    trapExit();
    writeItem('quote_packs', 'wise', quotePack);

    const c = ctx();
    c.idRegistry.paths.add('quote_packs/wise');

    expect(await rejectionOf(processItem('quote_packs', 'wise.json', c))).toBe('process.exit(1)');
  });

  it('should exit on a hash collision', async () => {
    trapExit();
    writeItem('quote_packs', 'wise', quotePack);

    const c = ctx();
    c.idRegistry.hashes.set(generateStableHash('quote_packs/wise', 'Alice'), 'quote_packs/other');

    expect(await rejectionOf(processItem('quote_packs', 'wise.json', c))).toBe('process.exit(1)');
  });
});

describe('processFolder', () => {
  it('should process every item in the folder through the limiter', async () => {
    writeItem('quote_packs', 'a', quotePack);
    writeItem('quote_packs', 'b', { ...quotePack, draft: true });

    const limiter = countingLimiter();
    const results = await processFolder('quote_packs', ctx(), limiter);

    expect(results).toHaveLength(2);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(limiter.calls).toBe(2);
    expect(console.log).toHaveBeenCalledWith('Processed 1 items in quote_packs');
  });

  it('should return an empty list when the folder does not exist', async () => {
    rmSync(path.join(tmp.dir, 'data/quote_packs'), { recursive: true });

    expect(await processFolder('quote_packs', ctx(), noLimit)).toEqual([]);
  });
});
