import crypto from 'node:crypto';
import fs from 'node:fs/promises';

import type { Look } from '@mue/widget-kit/setup';
import sharp from 'sharp';

import { SETUP_ICON_URL } from '../config.js';
import type { PresetSettingsItem } from '../types.js';

const SIZE = 256;
const GRADIENT = /^linear-gradient\(\s*(-?\d+)deg\s*,(.+)\)$/;
const STOP = /(#[\da-f]{6})(?:\s+(\d+)%)?/gi;
const HEX = /^#[\da-f]{6}$/i;

const colourOr = (colour: string | undefined, other: string) =>
  colour && HEX.test(colour) ? colour : other;

/** A CSS background as an SVG fill. Anything but a colour or a simple gradient becomes grey. */
function fillOf(colour = '') {
  const [, degrees, stops = ''] = GRADIENT.exec(colour) ?? [];

  if (degrees === undefined) {
    return { fill: colourOr(colour, '#46566b'), defs: '' };
  }

  const found = [...stops.matchAll(STOP)];
  const angle = (Number(degrees) * Math.PI) / 180;
  const [x, y] = [Math.sin(angle) / 2, -Math.cos(angle) / 2];

  const drawn = found.map(([, stop, at], index) => {
    const offset = at ?? Math.round((index / Math.max(1, found.length - 1)) * 100);
    return `<stop offset="${offset}%" stop-color="${stop}" />`;
  });

  return {
    fill: 'url(#page)',
    defs: `<linearGradient id="page" x1="${0.5 - x}" y1="${0.5 - y}" x2="${0.5 + x}" y2="${0.5 + y}">${drawn.join('')}</linearGradient>`,
  };
}

/** Draws a look as a small page: its background, a card and its accent. */
export function drawLook({
  accent,
  palette,
  widgetColour,
  surface = {},
  background,
}: Look): Promise<Buffer> {
  const { fill, defs } = fillOf(background?.colour);
  const text = colourOr(widgetColour, '#ffffff');
  const card = colourOr(surface.colour, palette?.background ?? '#000000');
  const opacity = surface.background === 'solid' ? 1 : (surface.opacity ?? 70) / 100;
  const radius = Math.min(44, (surface.radius ?? 12) * 1.8);

  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
      <defs>${defs}</defs>
      <rect width="${SIZE}" height="${SIZE}" fill="${fill}" />
      <rect x="52" y="52" width="152" height="26" rx="13" fill="${text}" />
      <rect x="40" y="104" width="176" height="104" rx="${radius}" fill="${card}" fill-opacity="${opacity}" />
      <rect x="64" y="136" width="40" height="40" rx="${Math.min(12, radius)}" fill="${colourOr(palette?.accent ?? accent, '#ff5c25')}" />
      <rect x="120" y="148" width="72" height="16" rx="8" fill="${text}" fill-opacity="0.75" />
    </svg>`),
  )
    .png({ palette: true })
    .toBuffer();
}

/** Gives a look without widgets a picture, when it doesn't bring its own. */
export async function writeSetupIcon(
  name: string,
  item: PresetSettingsItem,
): Promise<PresetSettingsItem> {
  const { look, widgets } = item.setup;

  if (item.icon_url || !look || widgets?.length) {
    return item;
  }

  const picture = await drawLook(look);
  const version = crypto.createHash('sha256').update(picture).digest('hex').slice(0, 8);

  await fs.mkdir('./dist/setup_icons', { recursive: true });
  await fs.writeFile(`./dist/setup_icons/${name}.png`, picture);

  const colour = /#[\da-f]{6}/i.exec(look.background?.colour ?? '')?.[0];

  return {
    ...item,
    colour: item.colour ?? colour,
    icon_url: `${SETUP_ICON_URL}/${name}.png?v=${version}`,
  };
}
