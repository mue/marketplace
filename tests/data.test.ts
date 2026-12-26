import { describe, it, expect } from 'bun:test';

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { idOf, validateItem, formatValidationError } from '@/utils.js';
import { FOLDERS } from '@/config.js';
import { drawLook } from '@/lib/setup-icon.js';
import { settingsForMue7 } from '@/lib/setups.js';
import { buildWidgetSchema } from '@/schema.js';
import type { CollectionFile, ItemData, PhotoPackItem, PresetSettingsItem } from '@/types.js';

const DATA_DIR = path.join(import.meta.dir, '..', 'data');

function readDir<T>(folder: string): Array<{ name: string; file: T }> {
  return readdirSync(path.join(DATA_DIR, folder)).map((entry) => ({
    name: entry.replace(/\.json$/, ''),
    file: JSON.parse(readFileSync(path.join(DATA_DIR, folder, entry), 'utf8')) as T,
  }));
}

const items = FOLDERS.flatMap((folder) =>
  readDir<ItemData>(folder).map(({ name, file }) => ({ folder, name, file })),
);
const published = items.filter((i) => i.file.draft !== true);
const collections = readDir<CollectionFile>('collections');

describe('marketplace data', () => {
  it('should only contain .json files', () => {
    for (const folder of [...FOLDERS, 'collections']) {
      for (const entry of readdirSync(path.join(DATA_DIR, folder))) {
        expect(entry).toEndWith('.json');
      }
    }
  });

  it('should contain published items', () => {
    expect(published.length).toBeGreaterThan(0);
  });

  describe.each(published.map((i) => [`${i.folder}/${i.name}`, i] as const))('%s', (path, item) => {
    it('should pass validation', () => {
      const result = validateItem(item.file, item.folder, path);
      expect(result.success ? 'valid' : formatValidationError(result.error!)).toBe('valid');
    });

    it('should use valid http(s) URLs', () => {
      const urls: string[] = [];

      if (item.file.icon_url) urls.push(item.file.icon_url);
      if (item.folder === 'photo_packs') {
        for (const photo of (item.file as { photos: unknown[] }).photos) {
          urls.push(
            typeof photo === 'string' ? photo : (photo as { url: { default: string } }).url.default,
          );
        }
      }

      for (const url of urls) {
        expect(url).toMatch(/^https?:\/\//);
        expect(() => new URL(url)).not.toThrow();
      }
    });
  });

  it('should give every item and collection a unique id', () => {
    const seen = new Map<string, string>();
    const ids = [
      ...published.map((i) => [`${i.folder}/${i.name}`, i.file] as const),
      ...collections
        .filter((c) => c.file.draft !== true)
        .map((c) => [`collections/${c.name}`, { author: 'marketplace' }] as const),
    ];

    for (const [canonicalPath, file] of ids) {
      const hash = idOf(canonicalPath, file);
      expect(seen.get(hash) ?? canonicalPath).toBe(canonicalPath);
      seen.set(hash, canonicalPath);
    }
  });
});

describe('setups', () => {
  const setups = published.filter((i) => i.folder === 'preset_settings');
  const packIds = new Set(published.map((i) => idOf(`${i.folder}/${i.name}`, i.file)));
  const withOwnSettings = setups.filter((i) => (i.file as PresetSettingsItem).settings);

  it.each(withOwnSettings.map((i) => [i.name, i.file as PresetSettingsItem] as const))(
    '%s looks the same in Mue 7 and 8',
    (_name, { setup, settings }) => {
      const { order, ...expected } = settingsForMue7(setup);

      expect(settings).toMatchObject(expected);
      expect(order).toBeString();
      expect((setup.packs ?? []).filter((id) => !packIds.has(id))).toEqual([]);
    },
  );

  const themes = setups.filter((i) => !(i.file as PresetSettingsItem).setup.widgets);

  it.each(themes.map((i) => [i.name, i.file as PresetSettingsItem] as const))(
    '%s gets a picture',
    async (_name, { setup }) => {
      expect((await drawLook(setup.look!)).length).toBeGreaterThan(500);
    },
  );
});

describe('photo packs that ask another site', () => {
  const packs = published
    .filter((i) => i.folder === 'photo_packs')
    .map((i) => [i.name, i.file as PhotoPackItem] as const);

  it.each(packs.filter(([, { photo_map }]) => photo_map))(
    '%s only sends settings it has',
    (_name, { photo_map, settings_schema = [] }) => {
      const texts = Object.values({ ...photo_map!.params, ...photo_map!.headers });
      const names = texts.flatMap((text) =>
        [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name!),
      );
      const known = ['date', 'page', ...settings_schema.map(({ key }) => key)];

      expect(names.filter((name) => !known.includes(name))).toEqual([]);
      expect(names.includes('page')).toBe(photo_map!.pages !== undefined);
    },
  );

  it.each(packs.filter(([, { direct_api }]) => direct_api))(
    '%s says how to ask it and whom to credit',
    (_name, { photo_map, attribution }) => {
      expect(photo_map).toBeDefined();
      expect(attribution?.source_name).toBeString();
    },
  );
});

it('lets an item keep its id when its author changes', () => {
  const before = idOf('photo_packs/a', { author: 'Ada' });

  expect(idOf('photo_packs/a', { author: 'Grace' })).not.toBe(before);
  expect(idOf('photo_packs/a', { author: 'Grace', id: before })).toBe(before);
  expect(() => idOf('photo_packs/a', { author: 'Ada', id: 'mine' })).toThrow();
});

describe('themes', () => {
  const themes = JSON.parse(readFileSync(path.join(DATA_DIR, 'themes.json'), 'utf8')) as Array<
    Record<string, string>
  >;

  it('have different names and colours', () => {
    const colours = themes.map(({ background, text, accent }) => [background, text, accent].join());

    expect(new Set(themes.map(({ name }) => name)).size).toBe(themes.length);
    expect(new Set(colours).size).toBe(themes.length);
  });

  it.each(themes.map((theme) => [theme.name!, theme] as const))(
    '%s is complete',
    (_name, theme) => {
      const { name, author, background, accent, text = '#000000', ...rest } = theme;

      expect(name && author).toBeTruthy();
      expect(rest).toEqual({});

      for (const colour of [background, accent, text]) {
        expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      }
    },
  );
});

describe('schema/widget.json', () => {
  it('should be up to date. Run bun run schema if not', () => {
    const saved = JSON.parse(readFileSync(path.join(DATA_DIR, '../schema/widget.json'), 'utf8'));
    expect(saved).toEqual(JSON.parse(JSON.stringify(buildWidgetSchema())));
  });
});

describe('examples', () => {
  const examples: Array<[string, (typeof FOLDERS)[number]]> = [
    ['photo_pack', 'photo_packs'],
    ['api_photo_pack', 'photo_packs'],
    ['quote_pack', 'quote_packs'],
    ['setup', 'preset_settings'],
    ['custom_widget', 'widgets'],
    ['ready_made_widget', 'widgets'],
  ];

  it.each(examples)('%s should be a valid item', (name, folder) => {
    const file = JSON.parse(
      readFileSync(path.join(DATA_DIR, `../examples/${name}.json`), 'utf8'),
    ) as ItemData;

    const result = validateItem(file, folder, `examples/${name}`);

    expect(result.success ? 'valid' : formatValidationError(result.error!)).toBe('valid');
  });
});

describe('marketplace collections', () => {
  const publishedPaths = new Set(published.map((i) => `${i.folder}/${i.name}`));

  describe.each(
    collections.filter((c) => c.file.draft !== true).map((c) => [c.name, c.file] as const),
  )('%s', (_name, file) => {
    it('should have a name, description and image', () => {
      expect(file.name).toBeTruthy();
      expect(file.description).toBeTruthy();
      expect(file.img).toMatch(/^https?:\/\//);
    });

    it('should only list published items', () => {
      for (const entry of file.items ?? []) {
        expect(publishedPaths.has(entry) ? entry : `${entry} (missing or draft)`).toBe(entry);
      }
    });

    it('should have a news link if it is a news collection', () => {
      if (file.news) expect(file.news_link).toMatch(/^https?:\/\//);
    });
  });
});

describe('featured.json', () => {
  it('should have the fields the extension shows', () => {
    const featured = JSON.parse(readFileSync(path.join(DATA_DIR, 'featured.json'), 'utf8'));

    for (const key of ['title', 'name', 'buttonText', 'buttonLink', 'colour']) {
      expect(featured[key]).toBeString();
    }

    expect(featured.buttonLink).toMatch(/^https?:\/\//);
    expect(featured.colour).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
