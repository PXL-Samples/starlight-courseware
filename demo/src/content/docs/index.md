---
title: starlight-courseware
description: A Starlight plugin for courses written in Markdown.
---

starlight-courseware turns a [Starlight](https://starlight.astro.build/) site into a course: diagrams that play a story step by step, small interactive widgets, slide decks, lab blocks and a glossary. Every word a student reads stays in the Markdown page; the plugin's code holds only layout and behavior.

This site is the plugin's demo: every page shows a block and the Markdown that makes it.

## What it adds

- **Diagrams**: a YAML file holds the drawing, the page holds the texts. A diagram can play stories, change the look of boxes and simulate logic circuits. See [Diagrams](blocks/diagrams/).
- **Widgets**: a `:::name` block runs a TypeScript file from `src/widgets/`. See [Widgets](blocks/widgets/).
- **Terminal recordings**: `:::cast` plays an asciinema recording. See [Terminal recordings](blocks/casts/).
- **Lab blocks**: steps, tabs, file trees, figures and videos, in plain Markdown. See [Lab blocks](blocks/lab/).
- **Slides**: `::::slide` blocks, a deck viewer, and an automatic arrangement of text and pictures. See [Slides](slides/).
- **Glossary**: the first use of a term on a page links to its definition. See [Glossary](glossary/).
- **Layout**: no top bar on wide screens, the logo and search at the top of the sidebar, a trail above the content, side panels that fold away.

## Install

The plugin is installed from GitHub, by tag. It needs Astro 7 and the Sätteri Markdown processor.

```sh
npm install github:PXL-Samples/starlight-courseware#v0.1.0 @astrojs/markdown-satteri
```

```js title="astro.config.mjs"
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

## Options

```js
courseware({
	theme: true, // the default colors; false keeps Starlight's own
	layout: true, // the sidebar, top bar, trail and fold buttons; false keeps Starlight's own
	glossary: 'glossary', // the slug of the glossary page; false turns the links off
});
```

## Where things go

```text
src/content/docs/   the pages
src/diagrams/       one YAML file per diagram
src/widgets/        one TypeScript file per widget of the site
public/casts/       terminal recordings (.cast)
```

`npx courseware-check-diagrams` checks every `:::diagram` block of the site against its YAML file, without a browser.
