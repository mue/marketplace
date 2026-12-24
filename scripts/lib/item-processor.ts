import { existsSync, readdirSync } from 'node:fs';

import {
  validateItem,
  generateStableHash,
  generateSlug,
  generateSearchText,
  readJSON,
  writeJSON,
  formatValidationError,
} from '../utils.js';

import { SETUP_ICON_URL } from '../config.js';
import { extractIconColour, attachPhotoBlurhashes } from './image-processing.js';
import { writeSetupIcon } from './setup-icon.js';
import { settingsForMue7 } from './setups.js';
import { countWidgets, isDarkColour, writeWidgetExtras } from './widgets.js';
import type {
  FolderType,
  ItemData,
  IdRegistry,
  ExtendedItemSummary,
  PhotoPackItem,
  PresetSettingsItem,
  QuotePackItem,
  WidgetItem,
  BuildCacheData,
} from '../types.js';

import { computeFileHash } from './git-history.js';
import type { GitTimestamps } from './git-history.js';

type Limiter = <T>(fn: () => Promise<T>) => Promise<T>;

export interface ProcessedItem {
  name: string;
  author: string;
  canonicalPath: string;
  summary: ExtendedItemSummary;
}

export interface ItemProcessorContext {
  gitHistoryMap: Map<string, GitTimestamps>;
  idRegistry: IdRegistry;
  cache: BuildCacheData;
  photoLimit: Limiter;
}

export async function processItem(
  folder: FolderType,
  item: string,
  ctx: ItemProcessorContext,
): Promise<ProcessedItem | null> {
  const path = `./data/${folder}/${item}`;
  let file = await readJSON<ItemData>(path);

  if (file.draft === true) return null;

  const name = item.replace('.json', '');
  const canonicalPath = `${folder}/${name}`;

  const validation = validateItem(file, folder, canonicalPath);
  if (!validation.success) {
    console.error(formatValidationError(validation.error!));
    process.exit(1);
  }

  const stableHash = generateStableHash(canonicalPath, file.author);

  if (ctx.idRegistry.paths.has(canonicalPath)) {
    console.error('DUPLICATE PATH: %s already exists', canonicalPath);
    process.exit(1);
  }

  if (ctx.idRegistry.hashes.has(stableHash)) {
    console.error(
      'HASH COLLISION: %s and %s generate same hash',
      canonicalPath,
      ctx.idRegistry.hashes.get(stableHash),
    );
    process.exit(1);
  }

  ctx.idRegistry.paths.add(canonicalPath);
  ctx.idRegistry.hashes.set(stableHash, canonicalPath);

  if (folder === 'widgets') {
    file = await writeWidgetExtras(name, file as WidgetItem);
  }

  if (folder === 'preset_settings') {
    const preset = await writeSetupIcon(name, file as PresetSettingsItem);
    preset.settings ??= settingsForMue7(preset.setup);
    file = preset;
  }

  const timestamps = ctx.gitHistoryMap.get(path);
  const now = new Date().toISOString();
  file.created_at = timestamps?.created_at ?? now;
  file.updated_at = timestamps?.updated_at ?? now;

  // it isn't published yet, so its colour can't be read from its address
  const drawn = file.icon_url?.startsWith(SETUP_ICON_URL);

  let isDark = false;
  let isLight = false;
  if ((folder === 'widgets' || drawn) && file.colour) {
    isDark = isDarkColour(file.colour);
    isLight = !isDark;
  } else if (file.icon_url) {
    const colour = await extractIconColour(file.icon_url, ctx.cache);

    if (colour) {
      file.colour = colour.colour;
      isDark = colour.isDark;
      isLight = colour.isLight;
    }
  }

  if (
    folder === 'photo_packs' &&
    (file as PhotoPackItem).photos &&
    !(file as PhotoPackItem).image_api &&
    !(file as PhotoPackItem).api_enabled
  ) {
    const fileHash = await computeFileHash(path);
    const successCount = await attachPhotoBlurhashes(
      file as PhotoPackItem,
      fileHash,
      ctx.cache,
      ctx.photoLimit,
    );

    const total = (file as PhotoPackItem).photos.length;
    if (successCount > 0) {
      console.log(`Added blur_hash to ${successCount}/${total} photos for ${name}`);
    } else if (total > 0) {
      console.warn(`Failed to generate any photo blurhashes for ${name}`);
    }
  }

  file.id = stableHash;
  file.canonical_path = canonicalPath;

  await writeJSON(`./dist/${folder}/${item}`, file);

  const summary: ExtendedItemSummary = {
    name,
    display_name: file.name,
    icon_url: file.icon_url,
    colour: file.colour,
    blurhash: file.blurhash,
    author: file.author,
    language: file.language,
    keywords: file.keywords,
    category_tags: file.category_tags,
    in_collections: [],
    id: stableHash,
    canonical_path: canonicalPath,
    type: folder,
    item_count:
      folder === 'widgets'
        ? countWidgets(file as WidgetItem)
        : ((file as PhotoPackItem).photos?.length ?? (file as QuotePackItem).quotes?.length ?? 0),
    created_at: file.created_at!,
    updated_at: file.updated_at!,
    search_text: generateSearchText(file, canonicalPath, file.author),
    slug: generateSlug(file.name),
    isDark,
    isLight,
    ...(folder === 'widgets' && {
      kind: (file as WidgetItem).recipe ? ('custom' as const) : ('ready' as const),
      icon: (file as WidgetItem).icon,
    }),
    ...(folder === 'photo_packs' && {
      api_enabled: (file as PhotoPackItem).api_enabled,
      api_provider: (file as PhotoPackItem).api_provider,
      api_endpoint: (file as PhotoPackItem).api_endpoint,
      direct_api: (file as PhotoPackItem).direct_api,
      cache_refresh_interval: (file as PhotoPackItem).cache_refresh_interval,
      requires_api_key: (file as PhotoPackItem).requires_api_key,
      settings_schema: (file as PhotoPackItem).settings_schema,
    }),
  };

  return { name, author: file.author, canonicalPath, summary };
}

export async function processFolder(
  folder: FolderType,
  ctx: ItemProcessorContext,
  limit: Limiter,
): Promise<Array<ProcessedItem | null>> {
  const categories = `./data/${folder}`;
  if (!existsSync(categories)) {
    return [];
  }

  const items = readdirSync(categories);
  console.log(`Processing ${items.length} items in ${folder}...`);

  const results = await Promise.all(
    items.map((item) => limit(() => processItem(folder, item, ctx))),
  );

  const processed = results.filter((r) => r !== null).length;
  console.log(`Processed ${processed} items in ${folder}`);
  return results;
}
