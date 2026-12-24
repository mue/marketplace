import crypto from 'crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { checkWidgetItem } from '@mue/widget-kit/item';
import { evaluateRecipe, ICON_NAMES, type Recipe } from '@mue/widget-kit/recipe';
import sharp from 'sharp';

import { WIDGET_CONFIG } from '../config.js';
import type { WidgetItem, WidgetSample } from '../types.js';

export interface WidgetProblem {
  path: string;
  message: string;
}

type Settled = { type: string; settings?: Record<string, unknown>; items?: Settled[] };

const HEX = /^#[0-9a-f]{6}$/i;

// Parts of an item only the marketplace uses. The rest is checked by @mue/widget-kit.
const OWN_FIELDS = ['colour', 'sample', 'language', 'draft', 'gallery'];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const say = (where: string, message: string): WidgetProblem => ({ path: where, message });

/** Settings that belong to one person, so nothing in the marketplace may carry them. */
export function checkBuiltIn(widgets: Settled[], where: string): WidgetProblem[] {
  return widgets.flatMap((widget, index) => {
    const at = `${where}[${index}]`;
    const known: readonly string[] = WIDGET_CONFIG.TYPES;
    const personal = WIDGET_CONFIG.PERSONAL[widget.type] ?? [];

    return [
      ...(known.includes(widget.type)
        ? []
        : [say(`${at}.type`, `Mue has no widget called "${widget.type}".`)]),
      ...personal
        .filter((name) => widget.settings?.[name] !== undefined)
        .map((name) =>
          say(`${at}.settings.${name}`, 'This is personal, so it can’t be in the marketplace.'),
        ),
      ...checkBuiltIn(widget.items ?? [], `${at}.items`),
    ];
  });
}

function checkSample(recipe: Recipe, sample: unknown): WidgetProblem[] {
  const names = Object.keys(recipe.data ?? {});

  if (sample === undefined) {
    return names.length
      ? [
          say(
            'sample',
            'Add a saved answer from each address, so the widget’s page can show it: { "now": "2027-01-31T12:00:00Z", "data": { "name": … } }.',
          ),
        ]
      : [];
  }

  const { now, data } = isObject(sample) ? sample : {};

  if (typeof now !== 'string' || Number.isNaN(Date.parse(now)) || !isObject(data)) {
    return [say('sample', 'This needs "now", a date, and "data", the saved answers.')];
  }

  if (JSON.stringify(sample).length > WIDGET_CONFIG.SAMPLE_MAX_LENGTH) {
    return [say('sample', 'This is over 20 KB. Leave out the parts the widget doesn’t show.')];
  }

  const missing = names.filter((name) => data[name] === undefined);

  if (missing.length) {
    return missing.map((name) => say(`sample.data.${name}`, 'There is no saved answer for this.'));
  }

  const { view } = evaluateRecipe(recipe, {
    now: Date.parse(now),
    data,
    language: 'en-GB',
    timeZone: 'Europe/London',
  });

  return view ? [] : [say('sample', 'The widget shows nothing with these answers.')];
}

export function checkWidget(file: WidgetItem): WidgetProblem[] {
  const about = Object.fromEntries(
    Object.entries(file).filter(([name]) => !OWN_FIELDS.includes(name)),
  );

  const { problems } = checkWidgetItem(about);

  // a warning means part of the widget does nothing, which is a mistake in a published item
  const found: WidgetProblem[] = problems.map(({ path: where, message }) => say(where, message));

  if (!file.icon && !file.icon_url) {
    found.push(say('icon', 'Choose an icon for the list, such as "clock".'));
  }

  if (file.colour !== undefined && !HEX.test(file.colour)) {
    found.push(say('colour', 'This should be a colour such as "#3f8f6b".'));
  }

  if (found.length) {
    return found;
  }

  return file.recipe ? checkSample(file.recipe, file.sample) : checkBuiltIn(file.items!, 'items');
}

export const describeProblems = (problems: WidgetProblem[]) =>
  problems
    .map(({ path: where, message }) => `\n  - ${where ? `${where}: ` : ''}${message}`)
    .join('');

const channels = (colour: string) =>
  [1, 3, 5].map((start) => parseInt(colour.slice(start, start + 2), 16));

export function isDarkColour(colour: string): boolean {
  const [red, green, blue] = channels(colour);
  return (red * 299 + green * 587 + blue * 114) / 1000 < 128;
}

const shade = (colour: string, towards: number, amount: number) =>
  `rgb(${channels(colour)
    .map((channel) => Math.round(channel + (towards - channel) * amount))
    .join(' ')})`;

const ICON_FOLDER = path.dirname(Bun.resolveSync('lucide-static/package.json', import.meta.dir));

/** Draws a widget's icon as a picture, so every version of Mue can show it like any other. */
export async function drawIcon(icon: string, colour: string): Promise<Buffer> {
  if (!(ICON_NAMES as readonly string[]).includes(icon)) {
    throw new Error(`There is no icon called "${icon}"`);
  }

  const source = await fs.readFile(`${ICON_FOLDER}/icons/${icon}.svg`, 'utf8');
  const shapes = source.slice(source.indexOf('>', source.indexOf('<svg')) + 1, -1);
  const lines = shapes.slice(0, shapes.lastIndexOf('</svg>'));

  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
      <linearGradient id="fill" x2="0" y2="1">
        <stop stop-color="${shade(colour, 255, 0.94)}" />
        <stop offset="1" stop-color="${shade(colour, 255, 0.82)}" />
      </linearGradient>
      <rect width="256" height="256" fill="url(#fill)" />
      <g transform="translate(59 59) scale(5.75)" fill="none" stroke="${shade(colour, 0, 0.45)}"
        stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${lines}</g>
    </svg>`),
  )
    .png({ palette: true })
    .toBuffer();
}

export async function writeWidgetExtras(name: string, file: WidgetItem): Promise<WidgetItem> {
  const { sample, gallery: _gallery, $schema: _schema, ...item } = file;
  const colour = item.colour ?? WIDGET_CONFIG.COLOUR;

  if (sample) {
    await fs.mkdir('./dist/widget_samples', { recursive: true });
    await fs.writeFile(`./dist/widget_samples/${name}.json`, `${JSON.stringify(sample)}\n`);
  }

  if (item.icon_url) {
    return item;
  }

  const picture = await drawIcon(item.icon!, colour);
  const version = crypto.createHash('sha256').update(picture).digest('hex').slice(0, 8);

  await fs.mkdir('./dist/widget_icons', { recursive: true });
  await fs.writeFile(`./dist/widget_icons/${name}.png`, picture);

  return {
    ...item,
    colour,
    icon_url: `${WIDGET_CONFIG.ICON_URL}/${name}.png?v=${version}`,
  };
}

export const countWidgets = ({ items = [] }: WidgetItem): number =>
  items.reduce((total, item) => total + (item.items?.length || 1), 0) || 1;

export type { WidgetSample };
