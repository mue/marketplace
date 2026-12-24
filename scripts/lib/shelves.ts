import fs from 'node:fs/promises';

import { SHELF_SIZE } from '../config.js';
import type {
  DataStructure,
  FolderType,
  PresetSettingsItem,
  WidgetItem,
  WidgetSample,
} from '../types.js';
import { readJSON, writeJSON } from '../utils.js';

type Shelved = Omit<Partial<WidgetItem & PresetSettingsItem>, 'type' | 'sample' | 'gallery'> & {
  id: string;
  name: string;
  display_name: string;
  type: string;
};

export interface ShelfEntry {
  item: Shelved;
  gallery?: string;
  sample?: WidgetSample;
}

const TYPES = { widgets: 'widget', preset_settings: 'settings' } as const;

/** An item as the API answers with it, so adding one from a shelf is the same as from Discover. */
function asAnswered(
  name: string,
  folder: keyof typeof TYPES,
  { settings: _forMue7, ...file }: WidgetItem & PresetSettingsItem,
): Shelved {
  return { ...file, id: file.id!, name, display_name: file.name, type: TYPES[folder] };
}

async function shelf(folder: keyof typeof TYPES, data: DataStructure): Promise<ShelfEntry[]> {
  const newest = Object.values(data[folder as FolderType])
    .toSorted((a, b) => b.created_at.localeCompare(a.created_at) || a.name.localeCompare(b.name))
    .slice(0, SHELF_SIZE);

  return Promise.all(
    newest.map(async ({ name }) => {
      const built = await readJSON<WidgetItem & PresetSettingsItem>(
        `./dist/${folder}/${name}.json`,
      );
      const { gallery, sample } = await readJSON<WidgetItem>(`./data/${folder}/${name}.json`);

      return {
        item: asAnswered(name, folder, built),
        ...(gallery && { gallery }),
        ...(sample && { sample }),
      };
    }),
  );
}

/** What Mue shows beside its own widgets and looks: complete, so it needs no other request. */
export async function writeShelves(data: DataStructure) {
  await fs.mkdir('./dist/shelf', { recursive: true });

  await writeJSON('./dist/shelf/widgets.json', await shelf('widgets', data));
  await writeJSON('./dist/shelf/setups.json', await shelf('preset_settings', data));
}
