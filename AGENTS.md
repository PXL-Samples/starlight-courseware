# AGENTS.md

Guidance for coding agents.

**Converting a course to Starlight with this plugin? Read [docs/converting-a-course.md](docs/converting-a-course.md).** It has every step, the tools (`courseware-import-svg`, `courseware-port-docsify`) and the checks. The rest of this file is about working on the plugin itself.

## What this is

A Starlight plugin (`index.mjs`) plus a demo site (`demo/`, an npm workspace that installs the plugin with `file:..`). README.md describes every block; `docs/diagrams.md` the diagram format.

## Rules

- Every text a reader sees comes from the Markdown page: a widget or diagram reads its texts from the block's `- **key**: text` list. Code holds no sentences for readers, only layout and behavior. Aria labels and button captions come from the page too.
- The plugin must work in any Starlight site: no course names, no fixed paths outside `src/diagrams/`, `src/widgets/`, `public/casts/` and the glossary page, no site-specific widths.
- Colors come from CSS variables (`--sl-*`, `--fig-*`), so figures follow the dark and light theme. A new color needs a value in both themes in `styles/theme.css`, with at least 4.5:1 contrast for text.
- Slides are judged in present mode at 1280x720 as well as in the page.
- A change to the diagram format goes into `widgets/_diagram.ts` (`readDiagram` checks it) and `docs/diagrams.md` together.
- Straight quotes, no em dashes, plain direct sentences.

## Checking a change

```sh
npm install
npm run build    # the demo site; the build fails on unknown blocks
npm run check    # every diagram block of the demo
npm run dev      # look at it in the browser, dark and light
```

## Releasing

Raise `version` in package.json, commit, tag `vX.Y.Z` and push the tag. Sites install it with `npm install github:PXL-Samples/starlight-courseware#vX.Y.Z`.
