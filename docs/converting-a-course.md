# Converting a Docsify course

Instructions for an agent (or a person) who moves a course from Docsify to a Starlight site with starlight-courseware. Read the whole file before starting, then README.md (the blocks) and docs/diagrams.md (the diagram format).

The result is a new repository next to the Docsify one. The Docsify repository is not changed: it stays the live course until the owner switches. A module that is ported is edited in the new site only from then on: its Docsify copy is frozen, and the port is never run over it again.

## What the Docsify course looks like

The tools expect the usual layout:

```text
README.md            the home page
_sidebar.md          the navigation
index.html           window.$docsify: name, logo, plugins
course/              the modules (courseDir; may have another name)
  01-intro/          one folder per module, numbered
    intro.md         the module's overview page
    01-first.md      its pages, numbered
    images/          its pictures and SVG diagrams
assets/img/          banner, logo
```

Look at the course before converting: which modules are published (in `_sidebar.md`), the `name` and `logo` in `index.html`, the Docsify plugins in use, and whether the course has hand-written SVGs, Mermaid blocks or other special syntax.

## Step 1: the new site

Create the repository next to the Docsify one, for example `my-course`, with these files. Copy them from `demo/` in this repository and change the names:

- `package.json`: `astro`, `@astrojs/starlight`, `@astrojs/markdown-satteri`, `sharp`, and `"starlight-courseware": "github:PXL-Samples/starlight-courseware#vX.Y.Z"` (the latest tag), plus the scripts `dev`, `build`, `preview` and `"check:diagrams": "courseware-check-diagrams"`.
- `astro.config.mjs`: `site` and `base` for GitHub Pages (`base` is `/<repo name>`), `trailingSlash: 'always'`, `markdown: { processor: satteri({ features: { smartPunctuation: false } }) }`, and in `starlight()`:
  - `title`: the course's name as the Docsify site has it (`name` in `index.html`);
  - `logo: { src: './src/assets/<banner>.png' }`: the Docsify `logo`, copied into `src/assets/`;
  - `plugins: [courseware()]`;
  - `sidebar`: one group per module in the course's order, `{ label: 'Module name', collapsed: true, items: [{ autogenerate: { directory: '<folder>' } }] }`, and a link to the glossary if there is one.
- `src/content.config.ts` and `tsconfig.json`: as in `demo/`.
- `.github/workflows/deploy.yml`: checkout, then `withastro/action`, then `actions/deploy-pages`; turn on Pages with "GitHub Actions" as the source.
- `.gitignore`: `node_modules/`, `dist/`, `.astro/`.

Run `npm install`. Nothing in the site's name, title, README or pages says "trial", "test" or "new": it is the course.

## Step 2: courseware.config.json

The conversion tools read this file in the site's folder:

```json
{
  "live": "https://example.github.io/my-docsify-course/",
  "courseDir": "course",
  "modules": {
    "01-intro": ["intro", "intro.md"],
    "02-processes": ["processes", "processes-overview.md"]
  },
  "svg": { "scale": 0.5, "colors": {} }
}
```

- `live`: the Docsify site. Links to modules that are not ported go there.
- `courseDir`: the folder of the modules in the Docsify repository.
- `modules`: every module to port, as Docsify folder -> [folder on the new site, the module's overview page]. Use short lowercase folder names. A module without an overview page gets `""`.
- `svg.scale`: from SVG units to diagram units. Diagrams are about 800 wide: 0.5 for SVGs drawn 1600 wide, 1 for SVGs drawn 800 wide.
- `svg.colors`: the course's SVG colors, as `"RRGGBB": "role"` (see step 3).

## Step 3: the diagrams

Skip this step if the course has no hand-written SVG diagrams. Photos, screenshots and logos stay images.

```sh
npx courseware-import-svg ../my-docsify-course/course --gallery
```

It writes one `src/diagrams/<name>.yaml` per SVG, and the page `src/content/docs/gallery.md` with every diagram above its original. The diagram texts of modules that are not ported yet wait in the gallery.

- It ends with a list of "colors without a role". Give each one a role in `svg.colors` (`user`, `kernel`, `hw`, `net`, `cfg`, `bad`, `good`, `mute`, `plain`, `ink`: one meaning per color, as the course uses it) and run it again with `--overwrite`.
- Run `npm run dev` and open `/gallery/`. Compare every diagram with its original: boxes, arrows, texts in their place. Fix a bad diagram in its YAML by hand; a hand-edited file is never overwritten.
- When a diagram needs something the format cannot express, the format grows in this plugin (`widgets/_diagram.ts` and `docs/diagrams.md`), not by a workaround in the course.

The importer was written for one house style (boxes and bands as rectangles with fills, texts centered or left-aligned, arrows as paths with markers). SVGs drawn another way come out with more free texts and shapes; check them in the gallery.

## Step 4: port the modules

One module at a time:

```sh
npx courseware-port-docsify ../my-docsify-course 01-intro
```

It writes `src/content/docs/<folder>/`: the overview page becomes `index.md`, the pages keep their names, the images are copied. It changes only this: the `# Title` becomes frontmatter, a hand-written "Sections on this page" list is dropped, `!>` and `?>` become `:::caution` and `:::tip`, links between ported modules become site links (others go to the live Docsify site), an SVG with a diagram file becomes a `:::diagram` block with its texts from the gallery, and an image with Docsify's `|size=60%` options or a caption becomes a `:::figure` block.

After each module, read every page and fix by hand what the script does not know:

- Docsify syntax it leaves alone: other plugin syntax (tabs, flexible alerts, `[!TIP]`), HTML that Starlight shows differently, `:id=` anchors, relative links to files outside the course.
- Mermaid blocks: draw them as diagrams (a YAML file in `src/diagrams/`); there is no Mermaid on the site.
- Lab instructions: turn numbered command lists into `::::steps`, distro variants into `::::tabs`, directory listings into `:::filetree` (README.md, "What it adds").
- Headings: one `#` title per page is in the frontmatter; the page itself starts at `##`.

Then build and check (step 7) before the next module.

## Step 5: the home page

`src/content/docs/index.md` is what students see first: port the Docsify `README.md` into it, with its banner, its description of the course and its license. The title is the course's name. Notes for authors (how pages are written, how widgets work, which tools exist) belong in the repository's README.md, never on a page of the site.

## Step 6: glossary and extras

- A glossary is optional: `src/content/docs/glossary.md` with `- **term**: definition` items. The first use of each term on every page then links to it.
- Stories, states and logic in diagrams, widgets, terminal recordings and slide decks are added after the port, page by page, where they help students. Every text stays in the Markdown block (README.md).

## Step 7: checks

After every module, and before every push:

```sh
npm run build            # fails on a missing diagram file, diagram texts that do not match, a missing recording
npm run check:diagrams   # every :::diagram block against its YAML file
```

Then look at the site with `npm run dev`:

- every page of the module, in the dark and the light theme;
- every diagram against its original (the gallery);
- links: click through the sidebar, and check the links to the live Docsify site;
- a phone width (375 px): nothing scrolls sideways.

## Step 8: publish

Push to `main`; the workflow deploys to `https://<owner>.github.io/<repo>/`. Tell the owner the address, which modules are ported, and what is left (modules not ported, diagrams that need a hand fix). When every published module is ported, the owner decides when the Docsify site stops being the live course.

## Keeping it up to date

A new version of the plugin is a new tag: change the tag in `package.json`, run `npm install`, build and check. A fix that every course would want goes into this repository, not into one course.
