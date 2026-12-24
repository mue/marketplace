import { readSetup, type Look, type Setup, type SetupWidget } from '@mue/widget-kit/setup';

import { checkBuiltIn, isDarkColour, type WidgetProblem } from './widgets.js';

const REASONS: Record<string, string> = {
  'newer-version': 'This was made for a newer version of Mue.',
  'unknown-field': 'Setups don’t have this.',
  'wrong-value': 'This value doesn’t fit here.',
  unsafe: 'This address or style is not allowed.',
  recipe: 'A setup can’t carry a recipe. Name a marketplace widget by its id.',
  'too-many': 'There are too many of these.',
};

/** Keys of Mue 7 that hold something personal or temporary, which a setup must never set. */
const NOT_LOOKS =
  /^(greetingName|birthday|birthdayage|birthdayenabled|location|language|timezone|notes|todo|stats|statsData|achievements|installed|messages|customQuote|customEvents|customBackground|quicklinks|applinks|customWidgets|customcss|firstRun|showWelcome|showReminder|offlineMode|experimental|debugtimeout|undefined|author|(current|next|welcome|favourite|photo_packs|quote_packs|backup).*)$/;

export function checkSetup(setup: unknown, settings?: Record<string, unknown>): WidgetProblem[] {
  const { setup: clean, dropped } = readSetup(setup);

  const problems = dropped.map(({ path, reason }) => ({
    path: path ? `setup.${path}` : 'setup',
    message: REASONS[reason] ?? 'This isn’t a setup.',
  }));

  if (!clean.look && !clean.widgets) {
    problems.push({ path: 'setup', message: 'This changes nothing. Add a look or some widgets.' });
  }

  return [
    ...problems,
    ...checkBuiltIn(clean.widgets ?? [], 'setup.widgets'),
    ...Object.keys(settings ?? {})
      .filter((key) => NOT_LOOKS.test(key))
      .map((key) => ({
        path: `settings.${key}`,
        message: 'This isn’t a look or a layout, so Mue 7 would change something personal.',
      })),
  ];
}

const flag = (value: unknown) => String(Boolean(value));

/** Orders and switches Mue 7 has. Everything else in a setup is new in Mue 8. */
const COLUMN = ['greeting', 'time', 'quicklinks', 'quote', 'date', 'message'];

const SWITCHES: Record<string, string> = {
  search: 'searchBar',
  greeting: 'greeting',
  time: 'time',
  quote: 'quote',
  date: 'date',
  quicklinks: 'quicklinksenabled',
  message: 'message',
  weather: 'weatherEnabled',
  maximise: 'view',
};

const SIZES: Record<string, string> = {
  greeting: 'zoomGreeting',
  time: 'zoomClock',
  date: 'zoomDate',
  quote: 'zoomQuote',
  weather: 'zoomWeather',
};

/** Mue 7 has no themes of its own colours, so it gets the closest of light and dark. */
function themeForMue7({ theme = 'auto', palette }: Look) {
  if (theme !== 'custom') return theme;

  return palette?.background && !isDarkColour(palette.background) ? 'light' : 'dark';
}

/** What Mue 7 can show of a setup, in the flat settings it reads. */
export function settingsForMue7({ look = {}, widgets = [] }: Setup): Record<string, string> {
  const { background = {}, widgetFont } = look;
  const all = widgets.flatMap((widget): SetupWidget[] => [widget, ...(widget.items ?? [])]);
  const find = (type: string) => all.find((widget) => widget.type === type);
  const shown = [...new Set(all.map(({ type }) => type))].filter((type) => COLUMN.includes(type));
  const { format } = find('time')?.settings ?? {};

  const settings: Record<string, unknown> = {
    background: flag(background.enabled ?? true),
    theme: themeForMue7(look),
    animations: flag(look.animations ?? true),
    blur: background.blur ?? 0,
    brightness: background.brightness ?? 90,
    backgroundFilter: background.filter ?? 'none',
    backgroundFilterAmount: background.filterAmount ?? 0,
    bgtransition: flag(background.transition ?? true),
    photoInformation: flag(background.photoInformation ?? true),
    ...(widgetFont?.family && {
      font: widgetFont.family,
      fontGoogle: 'true',
      fontweight: widgetFont.weight || '400',
      fontstyle: widgetFont.style || 'normal',
    }),
    ...(background.type === 'colour' &&
      background.colour && {
        backgroundType: 'colour',
        customBackgroundColour: background.colour,
      }),
  };

  if (widgets.length) {
    Object.assign(settings, {
      order: JSON.stringify([...shown, ...COLUMN.filter((type) => !shown.includes(type))]),
      timeformat: format ?? 'twentyfourhour',
      ...Object.fromEntries(Object.entries(SWITCHES).map(([type, key]) => [key, flag(find(type))])),
      ...Object.fromEntries(
        Object.entries(SIZES)
          .filter(([type]) => find(type))
          .map(([type, key]) => [key, find(type)!.settings?.zoom ?? 100]),
      ),
    });
  }

  return Object.fromEntries(Object.entries(settings).map(([key, value]) => [key, String(value)]));
}
