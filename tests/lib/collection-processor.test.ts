import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { processCollections } from '@/lib/collection-processor.js';
import { generateStableHash } from '@/utils.js';
import type { DataStructure, ExtendedItemSummary, IdRegistry } from '@/types.js';
import { fakeGit, rejectionOf, silenceConsole, trapExit, useTempDir } from '../helpers.js';

const tmp = useTempDir();

function writeCollection(name: string, content: object) {
  writeFileSync(`dist/collections/${name}.json`, JSON.stringify(content));
}

function history(...names: string[]) {
  return fakeGit(
    Object.fromEntries(
      names.map((n) => [
        `./data/collections/${n}.json`,
        ['2025-02-01T00:00:00Z', '2025-01-01T00:00:00Z'],
      ]),
    ),
  );
}

function makeData(): DataStructure {
  const summary = () => ({ in_collections: [] as string[] }) as ExtendedItemSummary;
  return {
    preset_settings: {},
    photo_packs: { pics: summary() },
    quote_packs: { wise: summary() },
    widgets: {},
  } as DataStructure;
}

function registry(): IdRegistry {
  return { hashes: new Map(), paths: new Set() };
}

beforeEach(() => {
  // absolute path, so a cwd mix-up can never delete the repo's own dist
  rmSync(path.join(tmp.dir, 'dist'), { recursive: true, force: true });
  mkdirSync('dist/collections', { recursive: true });
  silenceConsole();
});

afterEach(() => {
  mock.restore();
});

describe('processCollections', () => {
  it('should build collections and tag their items', async () => {
    writeCollection('mix', {
      name: 'Mix',
      img: 'https://x/c.png',
      description: 'A mix',
      items: ['photo_packs/pics', 'quote_packs/wise'],
    });
    const data = makeData();
    const ids = registry();

    const collections = await processCollections(data, history('mix'), ids);
    const id = generateStableHash('collections/mix', 'marketplace');

    expect(collections).toEqual({
      mix: {
        name: 'mix',
        display_name: 'Mix',
        img: 'https://x/c.png',
        description: 'A mix',
        news: false,
        items: ['photo_packs/pics', 'quote_packs/wise'],
        id,
        canonical_path: 'collections/mix',
        item_count: 2,
        created_at: '2025-01-01T00:00:00.000Z',
        updated_at: '2025-02-01T00:00:00.000Z',
      },
    });
    expect(data.photo_packs.pics.in_collections).toEqual(['mix']);
    expect(data.quote_packs.wise.in_collections).toEqual(['mix']);
    expect(ids.hashes.get(id)).toBe('collections/mix');
  });

  it('should skip drafts', async () => {
    writeCollection('draft', { name: 'D', img: '', description: '', draft: true, items: ['x/y'] });

    expect(await processCollections(makeData(), history(), registry())).toEqual({});
  });

  it('should keep the news link for news collections and allow no items', async () => {
    writeCollection('news', {
      name: 'News',
      img: 'https://x/n.png',
      description: 'News',
      news: true,
      news_link: 'https://x/blog',
    });

    const { news } = await processCollections(makeData(), history('news'), registry());

    expect(news).toMatchObject({
      news: true,
      news_link: 'https://x/blog',
      items: null,
      item_count: 0,
    });
  });

  it('should exit when a collection lists an item that does not exist', async () => {
    trapExit();
    writeCollection('bad', { name: 'B', img: '', description: '', items: ['quote_packs/nope'] });

    expect(await rejectionOf(processCollections(makeData(), history('bad'), registry()))).toBe(
      'process.exit(1)',
    );
  });

  it('should exit on a duplicate path', async () => {
    trapExit();
    writeCollection('mix', { name: 'M', img: '', description: '' });
    const ids = registry();
    ids.paths.add('collections/mix');

    expect(await rejectionOf(processCollections(makeData(), history('mix'), ids))).toBe(
      'process.exit(1)',
    );
  });

  it('should exit on a hash collision', async () => {
    trapExit();
    writeCollection('mix', { name: 'M', img: '', description: '' });
    const ids = registry();
    ids.hashes.set(generateStableHash('collections/mix', 'marketplace'), 'photo_packs/other');

    expect(await rejectionOf(processCollections(makeData(), history('mix'), ids))).toBe(
      'process.exit(1)',
    );
  });
});
