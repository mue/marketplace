import { describe, it, expect } from 'bun:test';

import {
  buildManifest,
  buildManifestLite,
  buildSearchIndex,
  buildStats,
} from '@/lib/output-writers.js';

import { OUTPUT_CONFIG } from '@/config.js';
import type { Collections, DataStructure, ExtendedItemSummary, FolderType } from '@/types.js';

function item(
  id: string,
  type: FolderType,
  created_at: string,
  extra: Partial<ExtendedItemSummary> = {},
): ExtendedItemSummary {
  return {
    id,
    name: id,
    display_name: `Display ${id}`,
    type,
    author: 'Alice',
    icon_url: `https://example.com/${id}.png`,
    colour: '#ffffff',
    canonical_path: `${type}/${id}`,
    in_collections: [],
    item_count: 1,
    created_at,
    updated_at: created_at,
    search_text: `search ${id}`,
    slug: id,
    ...extra,
  } as ExtendedItemSummary;
}

const collections = {
  col: {
    id: 'c1',
    name: 'col',
    display_name: 'Collection',
    img: 'https://example.com/c.png',
    description: 'desc',
    news: false,
    items: ['quote_packs/q1'],
    canonical_path: 'collections/col',
    item_count: 1,
    created_at: '2025-01-01T00:00:00.000Z',
    updated_at: '2025-01-01T00:00:00.000Z',
  },
} as Collections;

describe('buildManifest', () => {
  it('should combine metadata, collections, curators, data and the id index', () => {
    const data = {
      preset_settings: {},
      photo_packs: {},
      quote_packs: {},
      widgets: {},
    } as DataStructure;
    const manifest = buildManifest(data, collections, { Alice: ['x'] }, { h: 'x' }, '1.2.3', 'T');

    expect(manifest).toEqual({
      _version: '1.2.3',
      _generated_at: 'T',
      _schema_version: OUTPUT_CONFIG.SCHEMA_VERSION,
      collections,
      curators: { Alice: ['x'] },
      preset_settings: {},
      photo_packs: {},
      quote_packs: {},
      widgets: {},
      _id_index: { h: 'x' },
    });
  });
});

describe('buildManifestLite', () => {
  it('should keep only the lightweight item and collection fields', () => {
    const lite = buildManifestLite(
      [item('q1', 'quote_packs', '2025-01-01T00:00:00Z', { blurhash: 'B' })],
      collections,
      '1.0.0',
      'T',
    );

    expect(lite._version).toBe('1.0.0');
    expect(lite._generated_at).toBe('T');
    expect(lite._schema_version).toBe(OUTPUT_CONFIG.SCHEMA_VERSION);
    expect(lite.items).toEqual([
      {
        id: 'q1',
        name: 'q1',
        display_name: 'Display q1',
        type: 'quote_packs',
        author: 'Alice',
        icon_url: 'https://example.com/q1.png',
        colour: '#ffffff',
        blurhash: 'B',
      },
    ]);
    expect(lite.collections).toEqual([
      { id: 'c1', name: 'col', display_name: 'Collection', img: 'https://example.com/c.png' },
    ]);
  });
});

describe('buildSearchIndex', () => {
  it('should index items by author, keyword and category tag', () => {
    const index = buildSearchIndex([
      item('a', 'photo_packs', '2025-01-01T00:00:00Z', {
        keywords: ['cats', 'dogs'],
        category_tags: ['animals'] as ExtendedItemSummary['category_tags'],
      }),
      item('b', 'quote_packs', '2025-01-01T00:00:00Z', {
        author: 'Bob',
        keywords: ['cats'],
      }),
    ]);

    expect(index.items).toHaveLength(2);
    expect(index.items[0]).toEqual({
      id: 'a',
      canonical_path: 'photo_packs/a',
      type: 'photo_packs',
      search_text: 'search a',
      display_name: 'Display a',
      author: 'Alice',
      keywords: ['cats', 'dogs'],
      category_tags: ['animals'],
    });

    expect(index.authors).toEqual({ Alice: ['a'], Bob: ['b'] });
    expect(index.keywords).toEqual({ cats: ['a', 'b'], dogs: ['a'] });
    expect(index.category_tags).toEqual({ animals: ['a'] } as typeof index.category_tags);
  });

  it('should keep widgets on their own, out of what Mue 7 searches', () => {
    const index = buildSearchIndex([
      item('a', 'photo_packs', '2025-01-01T00:00:00Z'),
      item('b', 'widgets', '2025-01-01T00:00:00Z'),
    ]);

    expect(index.items.map(({ id }) => id)).toEqual(['a']);
    expect(index.widgets.map(({ id }) => id)).toEqual(['b']);
  });

  it('should handle items without keywords or tags', () => {
    const index = buildSearchIndex([item('a', 'quote_packs', '2025-01-01T00:00:00Z')]);
    expect(index.keywords).toEqual({});
    expect(index.category_tags).toEqual({} as typeof index.category_tags);
  });
});

describe('buildStats', () => {
  it('should count items per category and list the newest first', () => {
    const items = [
      item('old', 'quote_packs', '2024-01-01T00:00:00Z'),
      item('new', 'photo_packs', '2025-06-01T00:00:00Z'),
      item('mid', 'preset_settings', '2025-01-01T00:00:00Z'),
      item('made', 'widgets', '2025-07-01T00:00:00Z'),
    ];

    const data = {
      preset_settings: { mid: items[2] },
      photo_packs: { new: items[1] },
      quote_packs: { old: items[0] },
      widgets: { made: items[3] },
    } as unknown as DataStructure;

    const stats = buildStats(items, data, collections, { Alice: ['a'], Bob: ['b'] }, 'T');

    expect(stats.total_items).toBe(4);
    expect(stats.items_by_category).toEqual({
      preset_settings: 1,
      photo_packs: 1,
      quote_packs: 1,
      widgets: 1,
    });
    expect(stats.total_collections).toBe(1);
    expect(stats.total_curators).toBe(2);
    expect(stats.recent_items.map((i) => i.id)).toEqual(['new', 'mid', 'old']);
    expect(stats.recent_widgets.map((i) => i.id)).toEqual(['made']);
    expect(stats.generated_at).toBe('T');
    expect(items[0].id).toBe('old'); // input is not mutated
  });

  it('should cap recent items at the configured count', () => {
    const items = Array.from({ length: OUTPUT_CONFIG.RECENT_ITEMS_COUNT + 5 }, (_, i) =>
      item(`i${i}`, 'quote_packs', new Date(2025, 0, i + 1).toISOString()),
    );
    const data = {
      preset_settings: {},
      photo_packs: {},
      quote_packs: {},
      widgets: {},
    } as DataStructure;

    expect(buildStats(items, data, {}, {}, 'T').recent_items).toHaveLength(
      OUTPUT_CONFIG.RECENT_ITEMS_COUNT,
    );
  });
});
