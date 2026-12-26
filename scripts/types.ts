import type { Recipe } from '@mue/widget-kit/recipe';
import type { Setup, SetupWidget } from '@mue/widget-kit/setup';

export type FolderType = 'photo_packs' | 'quote_packs' | 'preset_settings' | 'widgets';

export type CategoryTag =
  // General themes
  | 'nature'
  | 'urban'
  | 'minimal'
  | 'colorful'
  | 'dark'
  | 'light'

  // Photo-specific
  | 'landscapes'
  | 'architecture'
  | 'animals'
  | 'space'
  | 'abstract'
  | 'seasonal'
  | 'travel'
  | 'vehicles'
  | 'food'
  | 'sports'

  // Quote-specific
  | 'motivational'
  | 'philosophical'
  | 'humor'
  | 'facts'
  | 'wisdom'

  // Setting-specific
  | 'productivity'
  | 'aesthetic'
  | 'gaming'
  | 'professional';

// Attribution configuration for photo packs
export interface AttributionConfig {
  enabled?: boolean; // Show attribution (default: true)
  photographer_link?: boolean; // Link photographer name (default: true)
  source_link?: boolean; // Link source platform name (default: true)
  source_name?: string; // Display name (e.g., "Unsplash", "Pexels")
  source_url?: string; // Platform homepage URL
  utm_enabled?: boolean; // Add UTM parameters to links (default: false)
  utm_source?: string; // utm_source parameter (default: "mue")
  utm_medium?: string; // utm_medium parameter (default: "referral")
  photo_page_link?: boolean; // Show "Photo" link to original page (default: true)
}

export interface PhotoEntry {
  url: { default: string };
  blur_hash?: string;
}

/** Where things are in the answer of an API or feed. Texts can hold {paths}, such as {user.name}. */
export interface PhotoMap {
  list: string; // The path to the photos, or their tag in a feed
  take?: number; // How many of them to use, from the first
  params?: Record<string, string>; // What to put in the address, instead of every setting under its key
  headers?: Record<string, string>; // What to send beside the address, such as a key
  pages?: number; // How many pages there are to choose {page} from
  url: string;
  photographer: string;
  photographer_page?: string;
  description?: string;
  photo_page?: string;
  colour?: string; // Shown until the photo has loaded
}

export interface PhotoPackItem {
  name: string;
  description: string;
  author: string;
  icon_url: string;
  photos: Array<string | PhotoEntry>;
  language?: string;
  keywords?: string[]; // Manual curated keywords for better discovery
  category_tags?: CategoryTag[]; // Predefined category tags
  draft?: boolean;
  colour?: string;
  blurhash?: string;
  photo_blurhashes?: Record<string, string>; // Blurhashes for individual photos keyed by URL
  image_api?: boolean; // Indicates photos come from dynamic API (skip blurhashing)
  // Attribution configuration
  attribution?: AttributionConfig;
  // API pack fields
  api_enabled?: boolean;
  api_provider?: string;
  api_endpoint?: string; // The API endpoint URL to fetch photos from
  photo_map?: PhotoMap; // Lets Mue 8 read any API or feed that websites may ask
  direct_api?: boolean; // If true, frontend calls provider directly (no backend proxy)
  requires_api_key?: boolean;
  cache_refresh_interval?: number; // Optional cache refresh interval in seconds (default: 3600)
  settings_schema?: Array<{
    key: string;
    type: string; // 'dropdown' | 'chipselect' | 'text' | 'switch' | 'slider'
    label: string;
    placeholder?: string;
    default?: unknown;
    required?: boolean;
    options?: Array<{ value: string; label: string; sends?: string }>; // sends: what a photo_map gets instead of the value
    secure?: boolean; // For API keys - stored base64 encoded
    help_text?: string;
    dynamic?: boolean; // Load options from API
    options_source?: string; // e.g., 'api:categories'
    min?: number; // For slider
    max?: number; // For slider
    step?: number; // For slider
  }>;
  id?: string;
  canonical_path?: string;
  created_at?: string;
  updated_at?: string;
}

export interface QuotePackItem {
  name: string;
  description: string;
  author: string;
  quotes: Array<{ quote: string; author?: string }>;
  language?: string;
  keywords?: string[]; // Manual curated keywords for better discovery
  category_tags?: CategoryTag[]; // Predefined category tags
  draft?: boolean;
  icon_url?: string;
  colour?: string;
  blurhash?: string;
  id?: string;
  canonical_path?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PresetSettingsItem {
  name: string;
  description: string;
  author: string;
  setup: Setup;
  settings?: Record<string, unknown>; // What Mue 7 reads. Made from the setup when left out
  language?: string;
  keywords?: string[]; // Manual curated keywords for better discovery
  category_tags?: CategoryTag[]; // Predefined category tags
  draft?: boolean;
  icon_url?: string;
  colour?: string;
  blurhash?: string;
  id?: string;
  canonical_path?: string;
  created_at?: string;
  updated_at?: string;
}

export interface WidgetSample {
  now: string;
  data: Record<string, unknown>;
}

export interface WidgetItem {
  $schema?: string;
  name: string;
  description: string;
  type: 'widget';
  author: string;
  version?: string;
  icon?: string;
  recipe?: Recipe; // A custom widget
  items?: SetupWidget[]; // Built-in widgets that are already set up
  gallery?: 'time_weather' | 'text' | 'search_links'; // The filter in “Add a widget”
  sample?: WidgetSample; // Saved answers for the preview, published on their own
  language?: string;
  keywords?: string[];
  category_tags?: CategoryTag[];
  draft?: boolean;
  icon_url?: string;
  colour?: string;
  blurhash?: string;
  id?: string;
  canonical_path?: string;
  created_at?: string;
  updated_at?: string;
}

export type ItemData = PhotoPackItem | QuotePackItem | PresetSettingsItem | WidgetItem;

export interface CollectionFile {
  name: string;
  img: string;
  description: string;
  news?: boolean;
  items?: string[];
  news_link?: string;
  draft?: boolean;
}

export interface Collection {
  name: string;
  display_name: string;
  img: string;
  description: string;
  news: boolean;
  items: string[] | null;
  id: string;
  canonical_path: string;
  item_count: number;
  created_at: string;
  updated_at: string;
  news_link?: string;
}

export interface ItemSummary {
  name: string;
  display_name: string;
  icon_url?: string;
  colour?: string;
  blurhash?: string;
  author: string;
  language?: string;
  in_collections: string[];
  id: string;
  canonical_path: string;
  type: FolderType;
  item_count: number;
  created_at: string;
  updated_at: string;
  views?: number;
  downloads?: number;
}

export interface IdRegistry {
  hashes: Map<string, string>;
  paths: Set<string>;
}

export interface DataStructure {
  preset_settings: Record<string, ItemSummary>;
  photo_packs: Record<string, ItemSummary>;
  quote_packs: Record<string, ItemSummary>;
  widgets: Record<string, ItemSummary>;
}

export interface Curators {
  [author: string]: string[];
}

export interface Collections {
  [name: string]: Collection;
}

export interface IdIndex {
  [hash: string]: string;
}

export interface ManifestOutput {
  _version: string;
  _generated_at: string;
  _schema_version: string;
  collections: Collections;
  curators: Curators;
  preset_settings: Record<string, ItemSummary>;
  photo_packs: Record<string, ItemSummary>;
  quote_packs: Record<string, ItemSummary>;
  widgets: Record<string, ItemSummary>;
  _id_index: IdIndex;
}

export interface BuildCacheData {
  gitHistory: Record<string, { created_at: string; updated_at: string; contentHash: string }>;
  colorCache: Record<string, { colour: string; isDark: boolean; isLight: boolean }>;
  photoBlurhashCache: Record<string, { blurhash: string; cachedAt: number; fileHash: string }>;
}

export interface ExtendedItemSummary extends ItemSummary {
  search_text: string;
  slug: string;
  keywords?: string[];
  category_tags?: CategoryTag[];
  isDark?: boolean;
  isLight?: boolean;
  api_enabled?: boolean;
  api_provider?: string;
  api_endpoint?: string;
  direct_api?: boolean;
  cache_refresh_interval?: number;
  requires_api_key?: boolean;
  settings_schema?: PhotoPackItem['settings_schema'];
  kind?: 'custom' | 'ready'; // Widgets only
  icon?: string;
}

export interface SearchIndexItem {
  id: string;
  canonical_path: string;
  type: FolderType;
  search_text: string;
  display_name: string;
  author: string;
  keywords?: string[];
  category_tags?: CategoryTag[];
}

export interface SearchIndex {
  items: SearchIndexItem[];
  widgets: SearchIndexItem[]; // On their own, because Mue 7 can't install them
  authors: Record<string, string[]>; // author -> item IDs
  keywords: Record<string, string[]>; // keyword -> item IDs
  category_tags: Record<CategoryTag, string[]>; // category_tag -> item IDs
}

export interface StatsOutput {
  total_items: number;
  items_by_category: Record<FolderType, number>;
  total_collections: number;
  total_curators: number;
  recent_items: ExtendedItemSummary[];
  recent_widgets: ExtendedItemSummary[]; // On their own, because Mue 7 can't install them
  generated_at: string;
}

export interface ManifestLite {
  _version: string;
  _generated_at: string;
  _schema_version: string;
  items: Array<{
    id: string;
    name: string;
    display_name: string;
    type: FolderType;
    author: string;
    icon_url?: string;
    colour?: string;
    blurhash?: string;
  }>;
  collections: Array<{
    id: string;
    name: string;
    display_name: string;
    img: string;
  }>;
}

export interface FilterOptions {
  author?: string;
  keywords?: string[];
  category_tags?: CategoryTag[];
  color_range?: string;
  date_from?: string;
  date_to?: string;
  min_items?: number;
  max_items?: number;
  language?: string;
}

export interface SortOptions {
  field: 'newest' | 'oldest' | 'popular' | 'name' | 'item_count' | 'updated';
  order: 'asc' | 'desc';
}

export interface PaginationMeta {
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
  has_more: boolean;
}

export interface RelatedItemsResponse {
  item: ItemSummary;
  related: ItemSummary[];
  reason: string;
}
