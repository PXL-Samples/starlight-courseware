# starlight-courseware

A [Starlight](https://starlight.astro.build/) plugin for courses written in Markdown: diagrams that play a story step by step, small interactive widgets, slide decks, lab blocks and a glossary. Every word a student reads stays in the Markdown page; the plugin's code holds only layout and behavior.

Demo and documentation of every block: https://pxl-samples.github.io/starlight-courseware/

## What it adds

| Block | What it does |
|---|---|
| `:::diagram{src="name"}` | A drawing from `src/diagrams/name.yaml`, with its texts in the block. It can play stories step by step, change the look of boxes, and simulate logic circuits. The labels are HTML, so they can be selected, searched and read aloud. |
| `:::name` | A widget: `src/widgets/name.ts` runs on the block, with its texts in the block. |
| `:::cast{src="name"}` | Plays `public/casts/name.cast`, an asciinema recording. |
| `:::deck`, `::::slide` | A slide deck in a page: the page shows the slides one under the other, and Present shows them full screen. Each slide arranges its text and pictures to fill a 16:9 frame. |
| `::::steps`, `::::tabs`, `:::filetree` | Lab blocks in plain `.md` pages, without MDX. |
| `:::figure`, `:::video` | A picture or a YouTube video (youtube-nocookie) with its caption. |
| glossary | The first use of a term from `src/content/docs/glossary.md` on a page links to its entry, with the definition on hover. |

It also sets the layout (no top bar on wide screens, logo and search at the top of the sidebar, a trail above the content, side panels that fold away), a theme, and Expressive Code's collapsible sections and line numbers.

## Install

It needs Astro 7, Starlight 0.43 or later and the Sätteri Markdown processor. It is installed from GitHub, by tag:

```sh
npm install github:PXL-Samples/starlight-courseware#v0.1.0 @astrojs/markdown-satteri
```

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { satteri } from '@astrojs/markdown-satteri';
import courseware from 'starlight-courseware';

export default defineConfig({
	markdown: { processor: satteri() },
	integrations: [
		starlight({
			title: 'My course',
			logo: { src: './src/assets/banner.png' },
			plugins: [courseware()],
		}),
	],
});
```

Options, with their defaults:

```js
courseware({
	theme: true, // the default colors (styles/theme.css); false keeps Starlight's own
	layout: true, // the sidebar, top bar, trail and fold buttons; false keeps Starlight's own
	glossary: 'glossary', // the slug of the glossary page; false turns the links off
});
```

A setting in the site's own Starlight config wins: its `components` replace the plugin's, and its `customCss` comes after the plugin's styles.

## A site that uses it

```text
astro.config.mjs
src/content/docs/   the pages (and glossary.md)
src/diagrams/       one YAML file per diagram
src/widgets/        the site's own widgets, one TypeScript file each
public/casts/       terminal recordings
```

A widget is a default-exported function that gets the block's element:

```ts
// src/widgets/counter.ts, used as :::counter in a page
import { texts, stage, button } from 'starlight-courseware/kit';

export default function counter(el: HTMLElement) {
	const tx = texts(el); // the block's "- **key**: text" items
	const s = stage(el); // the area to build in
	const out = document.createElement('p');
	let n = 0;
	button(s, tx.plain('btn'), () => (out.innerHTML = tx.html('msg', { n: ++n })));
	s.append(out);
}
```

`starlight-courseware/canvas` has a `Scene` for animated canvas figures that follow the theme, and drawing helpers.

Checks:

- The build stops on a `:::diagram` without its YAML file or whose texts do not match its parts, and on a `:::cast` without its recording. A `:::name` without a widget of that name is left in the page as text (Starlight's own `:::note` and `:::tip` use the same syntax), so a typo shows on the page.
- `npx courseware-check-diagrams` checks every diagram block against its YAML file without a browser: unknown ids, missing texts, stories that name parts that do not exist.

The diagram format: [docs/diagrams.md](docs/diagrams.md). Recording a terminal session: [tools/record-cast.sh](tools/record-cast.sh).

## Converting a Docsify course

[docs/converting-a-course.md](docs/converting-a-course.md) is the guide, written for an agent as well as a person: point your agent at that file. Two commands do the mechanical part, with the course's own values in `courseware.config.json`:

- `npx courseware-import-svg <docsify-repo>/course --gallery`: every hand-written SVG becomes a diagram file, with a gallery page to compare each with its original.
- `npx courseware-port-docsify <docsify-repo> <module>`: one module becomes Starlight pages, once.

## In this repository

```text
index.mjs        the plugin: styles, components, head script, Expressive Code plugins, Markdown plugins
markdown/        the Markdown plugins (widget, layout and glossary blocks) and the YAML loader
widgets/         the built-in widgets (diagram, deck, cast) and the helpers (_kit, _canvas, _diagram)
client/          the scripts for tabs and glossary popups
components/      the Starlight component overrides
styles/          theme.css, base.css (layout), widgets.css, layout.css, slides.css
bin/             courseware-check-diagrams
tools/           courseware-import-svg, courseware-port-docsify, record-cast.sh
demo/            the demo site, which documents every block
```

```sh
npm install
npm run dev      # the demo site at http://localhost:4321/starlight-courseware/
npm run build
npm run check    # the diagram checker on the demo
```

The package ships TypeScript and Astro sources; the site's Vite build compiles them.

## License

MIT
