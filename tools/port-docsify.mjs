#!/usr/bin/env node
// Ports one module of a Docsify course to Starlight pages, once. Run it in the new site's folder.
// Usage: npx courseware-port-docsify <docsify-repo> <module-dir>
// Example: npx courseware-port-docsify ../my-docsify-course 03-booting-linux
//
// The course's own values come from courseware.config.json in the site's folder:
//   {
//     "live": "https://example.github.io/my-course/",   the Docsify site, for links to unported pages
//     "courseDir": "course",                            the folder of the modules in the Docsify repo
//     "modules": {                                      Docsify module folder: [folder on the new site,
//       "01-intro": ["intro", "intro.md"]                 overview page of the module, or "" for none]
//     },
//     "svg": { "scale": 0.5, "colors": { "A9D4F5": "user" } }   see tools/import-svg.mjs
//   }
//
// A ported module is edited in this repo only: the script refuses to write into a folder that
// exists, so a second run cannot overwrite diagram blocks, stories and edits made after the port.
//
// What it changes, and nothing else:
// - "# Title" becomes frontmatter (Starlight prints the title itself)
// - the hand-written "Sections on this page:" list is dropped (Starlight shows "On this page")
// - Docsify callouts: "!> text" becomes :::caution, "?> text" becomes :::tip
// - links to pages of a module in "modules" become site links; links to other modules go to the
//   live Docsify site
// - a course SVG becomes a :::diagram block (src/diagrams/<name>.yaml) with its texts taken from
//   the gallery; the SVG stays inside the block as the picture without JavaScript
// - a photo or screenshot with Docsify's "|size=60%" and caption syntax becomes a :::figure block
// - images of other modules are copied next to the page
// Widgets and stories are added by hand afterwards.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const CONFIG = (() => {
	try {
		return JSON.parse(readFileSync('courseware.config.json', 'utf8'));
	} catch (err) {
		console.error(`courseware.config.json in this folder: ${err.message}. See the top of this script and docs/converting-a-course.md.`);
		process.exit(1);
	}
})();
/** The modules to port: Docsify folder -> [folder on this site, overview page]. */
const MODULES = CONFIG.modules ?? {};
const COURSE_DIR = CONFIG.courseDir ?? 'course';
// Docsify's hash routes: https://site/#/course/01-x/page
const LIVE = `${(CONFIG.live ?? '').replace(/\/?$/, '/')}#/`;

const [course, moduleDir] = process.argv.slice(2);
if (!MODULES[moduleDir]) {
	console.error(`usage: npx courseware-port-docsify <docsify-repo> <module-dir>; modules in courseware.config.json: ${Object.keys(MODULES).join(', ') || 'none'}`);
	process.exit(1);
}
const [target, overview] = MODULES[moduleDir];
const src = join(course, COURSE_DIR, moduleDir);
const out = join('src/content/docs', target);
if (existsSync(out)) {
	console.error(`${out} exists: a ported module is edited here, not ported again.`);
	process.exit(1);
}
mkdirSync(join(out, 'images'), { recursive: true });
if (existsSync(join(src, 'images'))) for (const f of readdirSync(join(src, 'images'))) copyFileSync(join(src, 'images', f), join(out, 'images', f));

// The texts of every diagram that no page shows yet, under its name.
const gallery = existsSync('src/content/docs/gallery.md') ? readFileSync('src/content/docs/gallery.md', 'utf8').replace(/\r\n/g, '\n') : '';
const blocks = new Map([...gallery.matchAll(/^:::diagram\{src="([^"]+)"\}\n([\s\S]*?)\n:::$/gm)].map((m) => [m[1], m[2].split('\n')]));

/** "Early mainframe room|size=60%|align=left" and "Figure: caption|style=italic" without the Docsify options. */
const options = (s = '') => {
	const [text, ...opts] = s.split('|').map((x) => x.trim());
	return { text, opts: Object.fromEntries(opts.map((o) => o.split('=').map((x) => x.trim()))) };
};

function image(alt, path, title) {
	const a = options(alt);
	const cap = options(title).text?.replace(/^Figure:\s*/, '');
	const name = basename(path).replace(/\.svg$/, '');
	if (path.endsWith('.svg') && existsSync(`src/diagrams/${name}.yaml`)) {
		const lines = blocks.get(name);
		if (!lines) throw new Error(`${name}: no text block in the gallery; run npx courseware-import-svg <docsify-repo>/${COURSE_DIR} --gallery first`);
		const texts = lines.flatMap((l) => (l.startsWith('- **title**:') ? [`- **title**: ${a.text}`, ...(cap ? [`- **rest**: ${cap}`] : [])] : [l]));
		return [`:::diagram{src="${name}"}`, `![${a.text}](${path})`, '', ...texts, ':::'].join('\n');
	}
	if (!Object.keys(a.opts).length && !cap) return `![${a.text}](${path})`;
	const width = a.opts.size ? `{width="${a.opts.size}"}` : '';
	return [`:::figure${width}`, `![${a.text}](${path})`, ...(cap ? ['', cap] : []), ':::'].join('\n');
}

for (const file of readdirSync(src).filter((f) => f.endsWith('.md'))) {
	const isOverview = file === overview;
	const slug = isOverview ? 'index' : file.slice(0, -3);
	let text = readFileSync(join(src, file), 'utf8').replace(/\r\n/g, '\n');

	const title = text.match(/^# (.+)\n/)[1];
	text = text.replace(/^# .+\n+/, '');
	text = text.replace(/^Sections on this page:\n\n(?:[ \t]*- .*\n)+\n*(?:---\n+)?/m, '');

	text = text.replace(/^!> (.+)$/gm, ':::caution\n$1\n:::');
	text = text.replace(/^\?> (.+)$/gm, ':::tip\n$1\n:::');

	text = text.replace(new RegExp(`\\]\\(${COURSE_DIR}\\/([^)/]+)\\/([^)#]+)\\.md(#[^)]*)?\\)`, 'g'), (m, mod, page, hash = '') => {
		const up = isOverview ? '../' : '../../';
		if (!MODULES[mod]) return `](${LIVE}${COURSE_DIR}/${mod}/${page}${hash ? '?id=' + hash.slice(1) : ''})`;
		const [dir, ov] = MODULES[mod];
		const pagePart = page === basename(ov, '.md') ? '' : `${page}/`;
		if (mod === moduleDir) return `](${isOverview ? './' : '../'}${pagePart}${hash})`;
		return `](${up}${dir}/${pagePart}${hash})`;
	});

	text = text.replace(/\]\(\.\.\/([^)/]+)\/images\/([^)\s]+)/g, (m, mod, img) => {
		const from = join(course, COURSE_DIR, mod, 'images', img);
		if (existsSync(from)) copyFileSync(from, join(out, 'images', img));
		return `](./images/${img}`;
	});

	// An image on a line of its own: ![alt|options](path "caption|options")
	text = text.replace(/^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)[ \t]*$/gm, (m, alt, path, title) => image(alt, path, title));

	const order = isOverview ? 0 : parseInt(file, 10) || 99;
	const label = isOverview ? '\n  label: Overview' : '';
	const front = `---\ntitle: ${JSON.stringify(title)}\nsidebar:\n  order: ${order}${label}\n---\n\n`;
	writeFileSync(join(out, `${slug}.md`), front + text);
	console.log(`${file} -> ${join(out, slug + '.md')}`);
}
