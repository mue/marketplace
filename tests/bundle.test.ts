import { describe, it, expect, beforeAll, afterAll } from 'bun:test';

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { Server } from 'bun';

import { makePng } from './helpers.js';

// runs the real bundle script against a small fixture repo, fully offline:
// icons and photos are served from a local server and git history comes from a temp repo.
const BUNDLE = path.join(import.meta.dir, '..', 'scripts', 'bundle.ts');
const COMMIT_DATE = '2025-01-02T03:04:05Z';

let server: Server<undefined>;
let fixture: string;
const originalCwd = process.cwd();

function write(dir: string, file: string, content: unknown) {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), JSON.stringify(content));
}

function git(dir: string, ...args: string[]) {
  const result = Bun.spawnSync(
    ['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args],
    {
      cwd: dir,
      env: { ...process.env, GIT_AUTHOR_DATE: COMMIT_DATE, GIT_COMMITTER_DATE: COMMIT_DATE },
    },
  );
  if (result.exitCode !== 0) throw new Error(result.stderr.toString());
}

function createFixture(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'mue-bundle-'));
  const base = `http://localhost:${server.port}`;

  write(dir, 'package.json', { version: '9.9.9' });
  write(dir, 'data/featured.json', { title: 'T' });
  write(dir, 'data/preset_settings/preset.json', {
    name: 'Preset',
    description: 'A preset',
    author: 'Alice',
    setup: { v: 1, look: { theme: 'dark' } },
  });

  write(dir, 'data/widgets/clock.json', {
    name: 'Clock',
    description: 'Two clocks',
    type: 'widget',
    author: 'Carol',
    icon: 'clock',
    items: [{ type: 'time' }, { type: 'group', items: [{ type: 'time' }, { type: 'date' }] }],
  });

  write(dir, 'data/photo_packs/pics.json', {
    name: 'Pics',
    description: 'Photos',
    author: 'Alice',
    icon_url: `${base}/icon.png`,
    photos: [{ url: { default: `${base}/p1.png` } }, { url: { default: `${base}/p2.png` } }],
  });

  write(dir, 'data/photo_packs/api.json', {
    name: 'Api',
    description: 'API photos',
    author: 'Bob',
    icon_url: `${base}/icon.png`,
    photos: [],
    api_enabled: true,
    api_provider: 'test',
    api_endpoint: 'https://api.example.com',
    settings_schema: [{ key: 'q' }],
  });

  write(dir, 'data/quote_packs/wise.json', {
    name: 'Wise',
    description: 'Quotes',
    author: 'Bob',
    quotes: [{ quote: 'Hi', author: 'Someone' }],
  });

  write(dir, 'data/quote_packs/draft.json', {
    name: 'Draft',
    description: 'Unfinished',
    author: 'Bob',
    quotes: [],
    draft: true,
  });

  write(dir, 'data/collections/mix.json', {
    name: 'Mix',
    img: `${base}/icon.png`,
    description: 'A mix',
    items: ['photo_packs/pics', 'quote_packs/wise'],
  });

  write(dir, 'data/collections/hidden.json', {
    name: 'Hidden',
    img: '',
    description: '',
    items: ['quote_packs/draft'],
    draft: true,
  });

  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'fixture');

  return dir;
}

function readOut(dir: string, file: string) {
  return JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
}

// async on purpose: a sync spawn would block the local image server the child fetches from
async function runBundle(dir: string, ...args: string[]) {
  const env: Record<string, string | undefined> = { ...process.env };
  delete env.CF_PAGES;

  const child = Bun.spawn([process.execPath, BUNDLE, ...args], {
    cwd: dir,
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);

  return { exitCode, output: stdout + stderr };
}

beforeAll(async () => {
  const png = await makePng([30, 90, 200]);

  server = Bun.serve({ port: 0, fetch: () => new Response(png) });
  fixture = createFixture();
});

afterAll(async () => {
  process.chdir(originalCwd);
  await server.stop(true);
  rmSync(fixture, { recursive: true, force: true });
});

describe('bundle', () => {
  it('should build the marketplace outputs from the data folder', async () => {
    // an older cache file without photoBlurhashCache should be upgraded, not rejected
    write(fixture, '.build-cache/build-cache.json', { gitHistory: {}, colorCache: {} });
    process.chdir(fixture);
    delete process.env.CF_PAGES;

    await import('@/bundle.js');
    process.chdir(originalCwd);

    const manifest = readOut(fixture, 'dist/manifest.json');
    expect(manifest._version).toBe('9.9.9');
    expect(Object.keys(manifest.preset_settings)).toEqual(['preset']);
    expect(Object.keys(manifest.photo_packs).sort()).toEqual(['api', 'pics']);
    expect(Object.keys(manifest.quote_packs)).toEqual(['wise']);
    expect(manifest.curators).toEqual({
      Alice: ['preset_settings/preset', 'photo_packs/pics'],
      Bob: ['photo_packs/api', 'quote_packs/wise'],
      Carol: ['widgets/clock'],
    });

    expect(Object.keys(manifest.collections)).toEqual(['mix']);
    expect(manifest.collections.mix.created_at).toBe('2025-01-02T03:04:05.000Z');
    expect(manifest.photo_packs.pics.in_collections).toEqual(['mix']);
    expect(manifest.quote_packs.wise.in_collections).toEqual(['mix']);
    expect(manifest.quote_packs.wise.created_at).toBe('2025-01-02T03:04:05.000Z');
    expect(manifest.photo_packs.pics.colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(Object.keys(manifest._id_index)).toHaveLength(6);

    const pics = readOut(fixture, 'dist/photo_packs/pics.json');
    expect(pics.id).toBe(manifest.photo_packs.pics.id);
    for (const photo of pics.photos) expect(photo.blur_hash).toBeString();

    // drafts are copied as raw data but not published in any index
    expect(readOut(fixture, 'dist/quote_packs/draft.json').id).toBeUndefined();
    expect(readOut(fixture, 'dist/featured.json')).toEqual({ title: 'T' });

    const lite = readOut(fixture, 'dist/manifest-lite.json');
    expect(lite.items).toHaveLength(5);
    expect(lite.collections.map((c: { name: string }) => c.name)).toEqual(['mix']);

    const search = readOut(fixture, 'dist/search-index.json');
    expect(search.items).toHaveLength(4);
    expect(search.widgets).toHaveLength(1);
    expect(Object.keys(search.authors).sort()).toEqual(['Alice', 'Bob', 'Carol']);
    expect(manifest.widgets.clock).toMatchObject({ kind: 'ready', item_count: 3 });

    const stats = readOut(fixture, 'dist/stats.json');
    expect(stats).toMatchObject({
      total_items: 5,
      items_by_category: { preset_settings: 1, photo_packs: 2, quote_packs: 1, widgets: 1 },
      total_collections: 1,
      total_curators: 3,
    });

    const cache = readOut(fixture, '.build-cache/build-cache.json');
    expect(Object.keys(cache.gitHistory)).toHaveLength(6);
    expect(Object.keys(cache.colorCache)).toHaveLength(1);
    expect(Object.keys(cache.photoBlurhashCache)).toHaveLength(2);
  });

  it('should ignore the cache with --full', async () => {
    const { exitCode, output } = await runBundle(fixture, '--full');

    expect(exitCode).toBe(0);
    expect(output).toContain('Full rebuild requested, skipping cache');
    expect(output).toContain('Items:       5');
  }, 30_000);

  it('should start fresh when the cache file is corrupt', async () => {
    writeFileSync(path.join(fixture, '.build-cache/build-cache.json'), '{ corrupt');

    const { exitCode, output } = await runBundle(fixture);

    expect(exitCode).toBe(0);
    expect(output).toContain('Failed to load cache, starting fresh');
  }, 30_000);

  it('should fail the build when a pack is invalid', async () => {
    const broken = mkdtempSync(path.join(tmpdir(), 'mue-bundle-broken-'));
    try {
      cpSync(fixture, broken, { recursive: true });
      write(broken, 'data/quote_packs/wise.json', { name: 'Wise', author: 'Bob', quotes: [] });

      const { exitCode, output } = await runBundle(broken);

      expect(exitCode).toBe(1);
      expect(output).toContain('Missing required field "description"');
    } finally {
      rmSync(broken, { recursive: true, force: true });
    }
  }, 30_000);

  it('should fail the build when a collection lists a missing pack', async () => {
    const broken = mkdtempSync(path.join(tmpdir(), 'mue-bundle-broken-'));
    try {
      cpSync(fixture, broken, { recursive: true });
      write(broken, 'data/collections/mix.json', {
        name: 'Mix',
        img: '',
        description: '',
        items: ['quote_packs/nope'],
      });

      const { exitCode, output } = await runBundle(broken);

      expect(exitCode).toBe(1);
      expect(output).toContain('Item "quote_packs/nope" in the "mix" collection does not exist');
    } finally {
      rmSync(broken, { recursive: true, force: true });
    }
  }, 30_000);
});
