<h1 align="center">Mue Marketplace</h1>

<p align="center">The photo packs, quote packs, widgets and setups people can add to Mue.</p>

<p align="center">
  <a href="https://muetab.com/marketplace">Marketplace</a> ·
  <a href="https://muetab.com/docs/marketplace/create">Documentation</a> ·
  <a href="https://discord.gg/zv8C9F8">Discord</a>
</p>

If you wish to create your own add-on, please read the [documentation](https://muetab.com/docs/marketplace/create), or make one on the [create page](https://muetab.com/marketplace/create).

## What goes where

| Folder                 | What it holds                         | Example                                                                                                      |
| ---------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `data/photo_packs`     | Photos, or an address that gives them | [photo_pack.json](examples/photo_pack.json), [api_photo_pack.json](examples/api_photo_pack.json)             |
| `data/quote_packs`     | Quotes                                | [quote_pack.json](examples/quote_pack.json)                                                                  |
| `data/preset_settings` | Setups: a look and a layout           | [setup.json](examples/setup.json)                                                                            |
| `data/widgets`         | Widgets, custom or ready-made         | [custom_widget.json](examples/custom_widget.json), [ready_made_widget.json](examples/ready_made_widget.json) |
| `data/collections`     | Lists of the items above              |                                                                                                              |

An item’s id comes from its file name and author. Before you change the `author` of something that is published, add its current id to the file as `id`, or it stops updating for people who have it.

Name a file in small letters with `_` for spaces, such as `cat_fact.json`. Don't rename it later, because its address comes from its name.

### Photo packs from another site

A pack can ask an API or feed for its photos, if that site lets browsers read it. Set `api_enabled`, `api_endpoint` and `photo_map`, which says where the photo and its credit are in the answer. [wikipedia_picture_of_the_day.json](data/photo_packs/wikipedia_picture_of_the_day.json) reads JSON and [nasa_picture_of_the_day.json](data/photo_packs/nasa_picture_of_the_day.json) reads a feed.

- `list` is the path to the photos, such as `query.pages`, or their tag in a feed. `take` limits how many are used.
- `url`, `photographer`, `description` and `photo_page` are texts with paths in them, such as `{user.name}`.
- `{date}` in the address is today, such as 2027-01-31. Settings are added to the address by their `key`.
- Mue 7 can't read these.

### Widgets

A custom widget has a `recipe`, and a ready-made one has `items`. The [guides](https://muetab.com/docs/widgets/introduction) explain both, and [@mue/widget-kit](https://github.com/mue/widget-kit) checks them.

- Start the file with `"$schema": "../../schema/widget.json"` to get suggestions in editors such as VS Code.
- `icon` is a name from the [list](https://muetab.com/docs/widgets/blocks#icons), and `colour` goes behind it.
- `gallery` says which filter it is under in **Add a widget** in Mue: `time_weather`, `text` or `search_links`. Leave it out for More.
- `sample` holds a saved answer from each address, so the widget's page can show it without asking those sites. Leave out the parts the widget doesn't use. It is not part of what people add.
- Only use services that work without a key and allow this use.

### Themes

`data/themes.json` is one list of the themes people choose under **Appearance** in Mue. A theme is a line with a `name`, an `author`, a `background` and an `accent`, and a `text` colour if the usual one doesn't suit it. Mue makes every other colour from those, and keeps text readable. Put dark ones first, by name within an author's group.

### Setups

A setup never holds anything personal. The easiest way to make one is to share your own from Mue and paste the link on the [create page](https://muetab.com/marketplace/create).

A setup with only a `look` is a theme: it changes the colours, font and background, and leaves people’s widgets where they are. Its icon is drawn for you.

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

## Contributing

Read the [contributing guidelines](https://github.com/mue/.github/blob/main/CONTRIBUTING.md) and [Code of Conduct](https://github.com/mue/.github/blob/main/CODE_OF_CONDUCT.md). For help, join us on [Discord](https://discord.gg/zv8C9F8).

## License

[MIT](LICENSE)
