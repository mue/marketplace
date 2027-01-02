import { describe, expect, it } from 'bun:test';

import { checkSetup, settingsForMue7 } from '@/lib/setups.js';
import { checkWidget, countWidgets, drawIcon, isDarkColour } from '@/lib/widgets.js';
import type { WidgetItem } from '@/types.js';

const custom: WidgetItem = {
  name: 'Cat fact',
  description: 'A fact about cats.',
  type: 'widget',
  author: 'Alice',
  icon: 'cat',
  recipe: {
    v: 1,
    data: { cat: { url: 'https://catfact.ninja/fact' } },
    view: { text: '{data.cat.fact}' },
  },
  sample: { now: '2026-12-23T12:00:00Z', data: { cat: { fact: 'Cats sleep.' } } },
};

const { recipe, sample, ...about } = custom;
const ready: WidgetItem = { ...about, items: [{ type: 'time' }] };
const pathsOf = (file: object) => checkWidget(file as WidgetItem).map(({ path }) => path);

describe('checkWidget', () => {
  it('should accept custom and ready-made widgets', () => {
    expect(checkWidget(custom)).toEqual([]);
    expect(checkWidget(ready)).toEqual([]);
  });

  it('should accept what only the marketplace uses', () => {
    expect(checkWidget({ ...custom, colour: '#aabbcc', language: 'en' })).toEqual([]);
  });

  it('should say where a mistake is', () => {
    expect(pathsOf({ ...custom, recipe: { v: 1, view: { txt: 'Hi' } } })[0]).toStartWith('recipe.');
    expect(pathsOf({ ...custom, colour: 'red' })).toEqual(['colour']);
    expect(pathsOf({ ...custom, icon: undefined })).toContain('icon');
    expect(pathsOf({ ...custom, descripton: 'typo' })).toEqual(['descripton']);
  });

  it('should ask for a sample that shows something', () => {
    const { now, data } = sample!;

    expect(pathsOf({ ...custom, sample: undefined })).toEqual(['sample']);
    expect(pathsOf({ ...custom, sample: { now: 'soon', data } })).toEqual(['sample']);
    expect(pathsOf({ ...custom, sample: { now, data: {} } })).toEqual(['sample.data.cat']);
    expect(pathsOf({ ...custom, sample: { now, data: { cat: {} } } })).toEqual(['sample']);
    expect(
      pathsOf({ ...custom, sample: { now, data: { cat: { fact: 'a'.repeat(20_000) } } } }),
    ).toEqual(['sample']);
  });

  it('should not need a sample when nothing is fetched', () => {
    expect(
      checkWidget({ ...about, recipe: { v: 1, view: { text: '{now | date}' } } } as WidgetItem),
    ).toEqual([]);
  });

  it('should refuse personal settings and unknown widgets, in groups too', () => {
    expect(pathsOf({ ...ready, items: [{ type: 'clok' }] })).toEqual(['items[0].type']);
    expect(
      pathsOf({
        ...ready,
        items: [{ type: 'group', items: [{ type: 'notes', settings: { text: 'secret' } }] }],
      }),
    ).toEqual(['items[0].items[0].settings.text']);
  });
});

describe('widget icons', () => {
  it('should draw any icon a widget can name', async () => {
    expect((await drawIcon('coins', '#f0a43a')).subarray(1, 4).toString()).toBe('PNG');
  });

  it('should refuse a name that is not in the list', () => {
    return expect(drawIcon('../../secret', '#f0a43a')).rejects.toThrow('no icon');
  });

  it('should tell dark colours from light ones', () => {
    expect(isDarkColour('#27355e')).toBe(true);
    expect(isDarkColour('#f0a43a')).toBe(false);
  });
});

describe('countWidgets', () => {
  it('should count what a group holds', () => {
    expect(countWidgets(custom)).toBe(1);
    expect(
      countWidgets({
        ...ready,
        items: [{ type: 'group', items: [{ type: 'time' }, { type: 'date' }] }],
      }),
    ).toBe(2);
  });
});

describe('checkSetup', () => {
  const setup = { v: 1, look: { theme: 'dark' }, widgets: [{ type: 'greeting' }] };

  it('should accept a look and a layout', () => {
    expect(checkSetup(setup, { theme: 'dark', order: '[]', quicklinksenabled: 'false' })).toEqual(
      [],
    );
  });

  it('should refuse anything personal, for Mue 7 as well', () => {
    const named = { ...setup, widgets: [{ type: 'greeting', settings: { name: 'Ada' } }] };

    expect(checkSetup(named)[0].path).toBe('setup.widgets[0].settings.name');
    expect(
      checkSetup(setup, { greetingName: 'Ada', location: 'Hull', currentQuote: '{}' }).map(
        ({ path }) => path,
      ),
    ).toEqual(['settings.greetingName', 'settings.location', 'settings.currentQuote']);
  });

  it('should refuse a setup that does nothing', () => {
    expect(checkSetup({ v: 1 })).toHaveLength(1);
    expect(checkSetup('dark')).not.toEqual([]);
  });
});

describe('settingsForMue7', () => {
  it('should turn a setup into the flat text settings Mue 7 reads', () => {
    const settings = settingsForMue7({
      v: 1,
      look: { theme: 'dark', background: { type: 'colour', colour: '#2e3440' } },
      widgets: [{ type: 'quote', settings: { zoom: 80 } }, { type: 'time' }],
    });

    expect(settings).toMatchObject({
      theme: 'dark',
      backgroundType: 'colour',
      customBackgroundColour: '#2e3440',
      quote: 'true',
      zoomQuote: '80',
      time: 'true',
      greeting: 'false',
      order: '["quote","time","greeting","quicklinks","date","message"]',
    });

    expect(Object.values(settings).every((value) => typeof value === 'string')).toBe(true);
  });

  it('should leave the layout alone when the setup has none', () => {
    expect(settingsForMue7({ v: 1, look: { theme: 'light' } })).not.toHaveProperty('order');
  });
});
