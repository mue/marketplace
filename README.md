# marketplace

Welcome to the Mue Marketplace repository. Here you can find a list of everything submitted to the marketplace.

If you wish to create your own add-on, please read the [documentation](https://muetab.com/docs/marketplace/create), or make one on the [create page](https://muetab.com/marketplace/create).

## What goes where

| Folder                 | What it holds                         | Example                                                                                                      |
| ---------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `data/photo_packs`     | Photos, or an address that gives them | [photo_pack.json](examples/photo_pack.json), [api_photo_pack.json](examples/api_photo_pack.json)             |
| `data/quote_packs`     | Quotes                                | [quote_pack.json](examples/quote_pack.json)                                                                  |
| `data/preset_settings` | Setups: a look and a layout           | [setup.json](examples/setup.json)                                                                            |
| `data/widgets`         | Widgets, custom or ready-made         | [custom_widget.json](examples/custom_widget.json), [ready_made_widget.json](examples/ready_made_widget.json) |
| `data/collections`     | Lists of the items above              |                                                                                                              |

Name a file in small letters with `_` for spaces, such as `cat_fact.json`. Don't rename it later, because its address comes from its name.

### Widgets

A custom widget has a `recipe`, and a ready-made one has `items`. The [guides](https://muetab.com/docs/widgets/introduction) explain both, and [@mue/widget-kit](https://github.com/mue/widget-kit) checks them.

- Start the file with `"$schema": "../../schema/widget.json"` to get suggestions in editors such as VS Code.
- `icon` is a name from the [list](https://muetab.com/docs/widgets/blocks#icons), and `colour` goes behind it.
- `sample` holds a saved answer from each address, so the widget's page can show it without asking those sites. Leave out the parts the widget doesn't use. It is not part of what people add.
- Only use services that work without a key and allow this use.

### Setups

A setup never holds anything personal. The easiest way to make one is to share your own from Mue and paste the link on the [create page](https://muetab.com/marketplace/create).

Mue 7 reads `settings` instead of `setup`. Leave it out and it is made for you.

## Development

### Building

```bash
bun run build
```

This will process all marketplace items and generate the manifest files in the `dist/` directory.

### Testing

```bash
# Run tests once
bun test

# Run tests in watch mode
bun run test:watch

# Run tests with coverage
bun run test:coverage
```

### Linting and formatting

```bash
# Lint with oxlint
bun run lint

# Format with oxfmt
bun run format
```
