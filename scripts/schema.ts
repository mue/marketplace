import { ITEM_TYPE } from '@mue/widget-kit/item';
import { widgetItemSchema } from '@mue/widget-kit/schema';

import { GALLERY_FILTERS } from './config.js';
import { writeJSON } from './utils.js';

/** The schema of a widget file, for editors: the package's own, with what the marketplace adds. */
export function buildWidgetSchema() {
  const schema = widgetItemSchema();

  return {
    ...schema,
    title: `Mue marketplace ${ITEM_TYPE}`,
    properties: {
      ...(schema.properties as Record<string, unknown>),
      colour: {
        type: 'string',
        pattern: '^#[0-9a-fA-F]{6}$',
        description: 'The colour behind the icon, such as #3f8f6b.',
      },
      language: { type: 'string', description: 'The language of the words, such as en.' },
      gallery: {
        type: 'string',
        enum: [...GALLERY_FILTERS],
        description:
          'Which filter it is under in “Add a widget” in Mue. Left out, it is under More.',
      },
      draft: { type: 'boolean', description: 'Keeps the widget out of the marketplace.' },
      sample: {
        type: 'object',
        required: ['now', 'data'],
        additionalProperties: false,
        description: 'Saved answers, so the marketplace can show the widget without asking anyone.',
        properties: {
          now: { type: 'string', description: 'When they were saved: 2027-01-31T12:00:00Z.' },
          data: { type: 'object', description: 'The answer from each address in the recipe.' },
        },
      },
    },
  };
}

if (import.meta.main) {
  await writeJSON('./schema/widget.json', buildWidgetSchema(), 2);
}
