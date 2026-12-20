#!/usr/bin/env node
// Checks every :::diagram block of the site without a browser: it reads the YAML file with the same
// code the page uses (widgets/_diagram.ts), with the texts of the block, so an unknown id, a
// missing position or a story that names a part that does not exist shows up here.
// Usage, in the site's folder: npx courseware-check-diagrams [page.md ...]   (default: every page)
import { register } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

// _diagram.ts is TypeScript written for Vite: bin/ts-hooks.mjs loads it the same way.
register('./ts-hooks.mjs', import.meta.url);
// The reader turns label HTML into plain text for tokens; a tag stripper is enough here.
globalThis.document = {
	createElement: () => {
		let h = '';
		return { set innerHTML(v) { h = v; }, get textContent() { return h.replace(/<[^>]*>/g, ''); } };
	},
};
const { readDiagram } = await import(new URL('../widgets/_diagram.ts', import.meta.url).href);

const pages = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pages(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : []));
const files = process.argv.slice(2).length ? process.argv.slice(2) : pages('src/content/docs');

let n = 0;
let bad = 0;
for (const file of files) {
	// Fenced code is left out: an example of a block in a code block is not a diagram of the page.
	const md = readFileSync(file, 'utf8')
		.replace(/\r\n/g, '\n')
		.replace(/^(\s*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2\s*$/gm, '');
	for (const m of md.matchAll(/^:::diagram\{src="([^"]+)"\}\n([\s\S]*?)\n:::$/gm)) {
		n++;
		const page = new Map();
		let last;
		for (const line of m[2].split('\n')) {
			const top = line.match(/^- \*\*([^*]+)\*\*:\s?(.*)$/);
			const sub = line.match(/^\s+- (.*)$/);
			if (top) page.set(top[1], (last = { head: top[2], lines: [] }));
			else if (sub && last) last.lines.push(sub[1]);
		}
		const yaml = `src/diagrams/${m[1]}.yaml`;
		try {
			readDiagram(parse(readFileSync(yaml, 'utf8')), yaml, page);
		} catch (err) {
			bad++;
			console.log(`${file}: ${err.message}`);
		}
	}
}
console.log(`${n} diagram blocks checked, ${bad} with errors`);
process.exit(bad ? 1 : 0);
