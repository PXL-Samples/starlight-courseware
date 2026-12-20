#!/usr/bin/env node
// Turns hand-written SVGs into diagram files (src/diagrams/*.yaml). Run it in the new site's folder.
//
// Usage:
//   npx courseware-import-svg <svg file or folder>... [--overwrite] [--gallery]
// Example, every SVG of a Docsify course:
//   npx courseware-import-svg ../my-docsify-course/course --gallery
//
// It reads courseware.config.json (see tools/port-docsify.mjs): "live" and "courseDir" for the
// gallery's links to the originals, and "svg":
//   "scale": factor from SVG units to diagram units (default 0.5: 1600 wide SVGs become 800);
//   "colors": { "RRGGBB": "role" } for the fills, strokes and text colors of your SVGs, added to the
//     house style below (roles: user, kernel, hw, net, cfg, bad, good, mute, plain, ink). The script
//     lists the colors it found without a role; give each one a role and run it again.
//
// What it does:
// - reads each SVG and its <style> block, and works out the color and text style of every element
//   (the house style of the course this script was written for, plus the colors in the config);
// - scales all coordinates (by default it halves them: 1600 wide SVGs become 800 wide diagrams);
// - band rectangles become bands, with their band title cut into the top edge;
// - box rectangles become boxes; the texts inside a box become its title and lines when they form
//   one block (all centered, or all left-aligned, and vertically in the middle). Otherwise the
//   texts stay free texts at their own place, so nothing moves;
// - paths become arrows (with heads where the SVG has markers) or shapes (closed paths);
// - circles become dots, with the number inside them as their label;
// - comments in the SVG are kept as comments in the YAML.
// Existing diagram files are skipped (they may be edited by hand) unless --overwrite is given.
// --gallery writes src/content/docs/gallery.md: every diagram above its original, for checking.
//
// When a diagram needs something the format cannot express, extend the format
// (the plugin starlight-courseware, widgets/_diagram.ts and docs/diagrams.md) and then this script.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename, relative } from 'node:path';
import { parse as parseYaml } from 'yaml';

const OUT = 'src/diagrams';
const CONFIG = existsSync('courseware.config.json') ? JSON.parse(readFileSync('courseware.config.json', 'utf8')) : {};
const LIVE = (CONFIG.live ?? '').replace(/\/?$/, '/');
const COURSE_DIR = CONFIG.courseDir ?? 'course';
const SCALE = CONFIG.svg?.scale ?? 0.5;

/* ---------- a small XML reader: elements, attributes, text and comments ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m)));

function parseXml(src) {
	const root = { tag: '#root', attrs: {}, children: [] };
	const stack = [root];
	const re = /<!--([\s\S]*?)-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([\w:-]+)\s*>|<([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
	for (const m of src.matchAll(re)) {
		const top = stack[stack.length - 1];
		if (m[1] !== undefined) top.children.push({ tag: '#comment', text: m[1].trim() });
		else if (m[2] !== undefined) top.children.push({ tag: '#text', text: m[2] });
		else if (m[3]) stack.pop();
		else if (m[4]) {
			const attrs = {};
			for (const a of m[5].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unent(a[2] ?? a[3]);
			const e = { tag: m[4], attrs, children: [] };
			top.children.push(e);
			if (!m[6]) stack.push(e);
		} else if (m[7]) top.children.push({ tag: '#text', text: unent(m[7]) });
	}
	return root.children.find((c) => c.tag === 'svg');
}

/* ---------- CSS of the <style> block ---------- */
function parseCss(css) {
	const rules = [];
	for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)) {
		const decl = {};
		for (const d of m[2].split(';')) {
			const i = d.indexOf(':');
			if (i > 0) decl[d.slice(0, i).trim()] = d.slice(i + 1).trim();
		}
		for (const sel of m[1].split(',')) {
			const s = sel.trim();
			const [tag, ...classes] = s.split('.');
			rules.push({ tag: tag || null, classes, decl });
		}
	}
	return rules;
}

const STYLE_PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'font-size', 'font-weight', 'font-family', 'font-style'];
const INHERITED = ['fill', 'font-size', 'font-weight', 'font-family', 'font-style'];

function computed(e, rules, parent) {
	const st = {};
	if (parent) for (const k of INHERITED) if (parent[k] !== undefined) st[k] = parent[k];
	const classes = (e.attrs.class ?? '').split(/\s+/).filter(Boolean);
	for (const r of rules) if ((!r.tag || r.tag === e.tag) && r.classes.every((c) => classes.includes(c)) && (r.tag || r.classes.length)) Object.assign(st, r.decl);
	for (const k of STYLE_PROPS) if (e.attrs[k] !== undefined) st[k] = e.attrs[k];
	for (const d of (e.attrs.style ?? '').split(';')) {
		const i = d.indexOf(':');
		if (i > 0) st[d.slice(0, i).trim()] = d.slice(i + 1).trim();
	}
	return st;
}

/* ---------- colors and text styles of the house style ---------- */
const ROLE = {
	// box fills
	A9D4F5: 'user', ADDCAB: 'kernel', F7BE85: 'hw', CDBDEB: 'net', FFE08A: 'cfg', F6C1C1: 'bad', EDF2F7: 'mute', FFFFFF: 'plain',
	// band fills
	D6E9FA: 'user', D8EFD8: 'kernel', FDE9D6: 'hw', ECE5F7: 'net', FFF3C4: 'cfg', F9E0E0: 'bad', F4F6F8: 'mute',
	// strokes and text colors
	'405B73': 'user', '45674A': 'kernel', '8F5B0A': 'hw', '5E4A85': 'net', '8A6D1F': 'cfg', '8C4A4A': 'bad',
	'7B8794': 'mute', '83909A': 'mute', '52606D': 'mute', CBD2D9: 'plain', '34434D': 'ink', '25313D': 'ink', '1F2933': 'ink',
	'2F7A4F': 'good', B83232: 'bad',
	// the course's own colors (courseware.config.json, "svg": { "colors": ... })
	...Object.fromEntries(Object.entries(CONFIG.svg?.colors ?? {}).map(([k, v]) => [k.replace('#', '').toUpperCase(), v])),
};
const unknownColors = new Map();
function role(hex, where) {
	if (!hex || hex === 'none') return null;
	const h = hex.replace('#', '').toUpperCase();
	const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
	if (ROLE[full]) return ROLE[full];
	unknownColors.set(full, (unknownColors.get(full) ?? 0) + 1);
	return 'mute';
}
const num = (v, d = 0) => (v === undefined ? d : parseFloat(v));
const isBold = (st) => st['font-weight'] === 'bold' || num(st['font-weight'], 400) >= 600;
const isMono = (st) => /mono|consolas|courier/i.test(st['font-family'] ?? '');

/** The style tokens of a text: size, weight, italic and color, as in src/diagrams/README.md. */
function textStyle(st) {
	const fs = num(st['font-size'], 24);
	const mono = isMono(st);
	let base = fs >= 40 ? 'title' : fs >= 29 ? 'head' : fs >= 26 ? 'name' : fs >= 23.5 ? 'label' : 'small';
	if (mono && (base === 'label' || base === 'small')) base = 'mono';
	const t = [base];
	if (mono && base !== 'mono') t.push('mono');
	const strong = ['title', 'head', 'name'].includes(base);
	if (isBold(st) && !strong) t.push('bold');
	if (!isBold(st) && strong) t.push('normal');
	if (st['font-style'] === 'italic') t.push('italic');
	const c = (st.fill ?? '').toUpperCase() === '#FFFFFF' ? 'ink' : role(st.fill);
	if (c && c !== 'ink') t.push(c);
	return t.join(' ');
}

/** The words of a text, with `mono` and **bold** for tspans that differ from the text itself. */
function runs(e, st, rules, stats) {
	let out = '';
	for (const c of e.children) {
		if (c.tag === '#text') out += c.text;
		else if (c.tag === 'tspan') {
			const ts = computed(c, rules, st);
			let s = runs(c, ts, rules, stats);
			if (isMono(ts) && !isMono(st)) s = `\`${s}\``;
			// A word in another color: [word]{good}, as in src/diagrams/README.md.
			if ((ts.fill ?? '').toUpperCase() !== (st.fill ?? '').toUpperCase()) {
				const c = role(ts.fill);
				if (c && c !== role(st.fill)) {
					s = `[${s}]{${c}}`;
					stats.inlineColor++;
				}
			}
			if (isBold(ts) && !isBold(st)) s = `**${s}**`;
			out += s;
		}
	}
	return out.replace(/\s+/g, ' ');
}

/* ---------- paths ---------- */
/** The pieces of a path: each M starts a new piece. */
function pathPieces(d, off) {
	return (d.match(/[Mm][^Mm]*/g) ?? []).map((piece, i, all) => {
		// A relative m continues from the end of the piece before it.
		const prev = i && /^m/.test(piece) ? pathPoints(all.slice(0, i).join(' '), [0, 0]).pts.at(-1) : null;
		return pathPoints(prev ? `M ${prev[0]} ${prev[1]} ${piece.replace(/^m/, 'l')}` : piece, off);
	});
}

function pathPoints(d, [ox, oy]) {
	const pts = [];
	let closed = false, cx = 0, cy = 0;
	const toks = d.match(/[MLHVQZmlhvqz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
	let i = 0, cmd = '';
	const n = () => parseFloat(toks[i++]);
	while (i < toks.length) {
		if (/[A-Za-z]/.test(toks[i])) cmd = toks[i++];
		const rel = cmd === cmd.toLowerCase();
		switch (cmd.toUpperCase()) {
			case 'M': case 'L': { const x = n(), y = n(); cx = rel ? cx + x : x; cy = rel ? cy + y : y; pts.push([cx, cy]); break; }
			case 'H': { const x = n(); cx = rel ? cx + x : x; pts.push([cx, cy]); break; }
			case 'V': { const y = n(); cy = rel ? cy + y : y; pts.push([cx, cy]); break; }
			case 'Q': {
				let qx = n(), qy = n(), x = n(), y = n();
				if (rel) { qx += cx; qy += cy; x += cx; y += cy; }
				for (let k = 1; k <= 6; k++) {
					const t = k / 6, u = 1 - t;
					pts.push([u * u * cx + 2 * u * t * qx + t * t * x, u * u * cy + 2 * u * t * qy + t * t * y]);
				}
				cx = x; cy = y;
				break;
			}
			case 'Z': closed = true; break;
			default: i++;
		}
	}
	return { pts: pts.map(([x, y]) => [x + ox, y + oy]), closed };
}

/* ---------- one SVG ---------- */
const half = (v) => Math.round(v * SCALE * 2) / 2; // SVG units -> diagram units, rounded to 0.5
const SMALL = new Set(['the', 'a', 'an', 'of', 'by', 'to', 'in', 'on', 'at', 'for', 'and', 'or', 'is', 'it', 'its', 'with', 'from', 'as', 'be', 'are']);
const slug = (t) => {
	const words = t.toLowerCase().replace(/\[([^\]]*)\]\{[^}]*\}/g, '$1').replace(/`|\*/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
	const big = words.filter((w, i) => !SMALL.has(w) || (w.length === 1 && i === words.length - 1)); // keep the A of Process A
	return (big.length ? big : words).slice(0, 3).join('-');
};

/** A label (with our `code`, **bold** and [words]{style}) as Markdown text: everything else that
 *  Markdown would read as markup is escaped, outside code spans. */
function md(t) {
	const out = t
		.split(/(`[^`]*`)/)
		.map((part, i) =>
			i % 2
				? part
				: part
						.replace(/\\/g, '\\\\')
						.replace(/</g, '\\<')
						.replace(/(?<!\*)\*(?!\*)/g, '\\*')
						.replace(/(^|[^\w])_|_(?=[^\w]|$)/g, (m) => m.replace('_', '\\_'))
						.replace(/:(?=[A-Za-z])/g, '\\:')
						.replace(/\[(?![^\]]*\]\{)/g, '\\['),
		)
		.join('');
	// A line that starts like a list, a heading or a quote stays text.
	return out.replace(/^(\d+)\.(\s)/, '$1\\.$2').replace(/^([-+#>])/, '\\$1');
}

function importSvg(file) {
	const svg = parseXml(readFileSync(file, 'utf8'));
	const [, , VW, VH] = (svg.attrs.viewBox ?? `0 0 ${svg.attrs.width} ${svg.attrs.height}`).split(/[\s,]+/).map(Number);
	const css = [];
	(function findStyle(e) {
		for (const c of e.children ?? []) {
			if (c.tag === 'style') css.push(c.children.map((t) => t.text).join(''));
			else findStyle(c);
		}
	})(svg);
	const rules = parseCss(css.join('\n'));
	const stats = { inlineColor: 0, freeTexts: 0, folded: 0 };

	// Flatten the drawing into a list, in document order, with comments in between.
	const items = [];
	const header = [];
	(function walk(e, off, st) {
		for (const c of e.children ?? []) {
			if (c.tag === '#comment') {
				if (/hand-written svg|white background|arrows last|do not cover|diagram style|<style>/i.test(c.text)) continue;
				if (!items.length && header.length < 3 && !/=====/.test(c.text)) header.push(c.text);
				else items.push({ t: 'comment', text: c.text });
				continue;
			}
			if (c.tag === 'defs' || c.tag === 'style' || c.tag === 'marker' || c.tag.startsWith('#')) continue;
			const cs = computed(c, rules, st);
			const a = c.attrs;
			if (c.tag === 'g') {
				const m = (a.transform ?? '').match(/translate\(\s*(-?[\d.]+)[\s,]*(-?[\d.]+)?\s*\)/);
				walk(c, m ? [off[0] + +m[1], off[1] + +(m[2] ?? 0)] : off, cs);
			} else if (c.tag === 'rect') {
				const r = { t: 'rect', x: num(a.x) + off[0], y: num(a.y) + off[1], w: num(a.width), h: num(a.height), st: cs, cls: a.class ?? '' };
				if (r.x <= 0 && r.y <= 0 && r.w >= VW && r.h >= VH) continue; // the white background
				items.push(r);
			} else if (c.tag === 'text') {
				items.push({ t: 'text', x: num(a.x) + off[0], y: num(a.y) + off[1], anchor: a['text-anchor'] ?? 'start', fs: num(cs['font-size'], 24), style: textStyle(cs), text: runs(c, cs, rules, stats).trim(), cls: a.class ?? '' });
			} else if (c.tag === 'path') {
				// One part per piece; a marker-start belongs to the first piece, a marker-end to the last.
				const pieces = pathPieces(a.d ?? '', off).filter((p) => p.pts.length >= 2);
				pieces.forEach(({ pts, closed }, k) => items.push({ t: 'path', pts, closed, st: cs, cls: a.class ?? '', start: !!a['marker-start'] && k === 0, end: !!a['marker-end'] && k === pieces.length - 1 }));
			} else if (c.tag === 'circle') {
				items.push({ t: 'circle', x: num(a.cx) + off[0], y: num(a.cy) + off[1], r: num(a.r), st: cs });
			}
		}
	})(svg, [0, 0], {});

	const rects = items.filter((i) => i.t === 'rect');
	const isBand = (r) => r.cls.split(/\s+/).some((c) => c.startsWith('band'));
	const bands = rects.filter(isBand);
	const boxes = rects.filter((r) => !isBand(r));
	const texts = items.filter((i) => i.t === 'text');
	const inside = (r, x, y, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
	const mid = (t) => [t.anchor === 'start' ? t.x + 2 : t.anchor === 'end' ? t.x - 2 : t.x, t.y - 0.35 * t.fs];
	const used = new Set();

	// Numbers inside dots.
	for (const c of items.filter((i) => i.t === 'circle')) {
		const t = texts.find((t) => !used.has(t) && Math.hypot(mid(t)[0] - c.x, mid(t)[1] - c.y) <= c.r);
		if (t) {
			c.label = t.text;
			used.add(t);
		}
	}

	// Band titles: the top-left text in the head style, just inside the top edge.
	for (const b of bands) {
		const t = texts
			.filter((t) => !used.has(t) && t.anchor === 'start' && (t.cls.includes('band-title') || t.style.startsWith('head')) && inside(b, ...mid(t)) && t.y - b.y < 70)
			.sort((p, q) => p.y - q.y || p.x - q.x)[0];
		if (t) {
			b.label = t.text;
			used.add(t);
		}
	}

	// Texts inside a box become its title and lines when they form one block in its middle.
	const contains = (b, r) => b !== r && r.x >= b.x - 1 && r.y >= b.y - 1 && r.x + r.w <= b.x + b.w + 1 && r.y + r.h <= b.y + b.h + 1;
	for (const b of boxes) {
		const mine = texts.filter((t) => !used.has(t) && inside(b, ...mid(t)) && !boxes.some((o) => o !== b && contains(b, o) && inside(o, ...mid(t))));
		const smaller = mine.filter((t) => boxes.every((o) => o === b || !inside(o, ...mid(t)) || o.w * o.h >= b.w * b.h));
		if (!smaller.length || boxes.some((o) => contains(b, o))) continue;
		const ts = smaller.sort((p, q) => p.y - q.y);
		const anchors = new Set(ts.map((t) => t.anchor));
		let align = null;
		if (anchors.size === 1 && anchors.has('middle') && ts.every((t) => Math.abs(t.x - (b.x + b.w / 2)) < 0.1 * b.w)) align = 'center';
		else if (anchors.size === 1 && anchors.has('start') && ts.every((t) => Math.abs(t.x - ts[0].x) < 8 && t.x - b.x < 0.35 * b.w)) align = 'left';
		else if (anchors.size === 1 && anchors.has('end') && ts.every((t) => Math.abs(t.x - ts[0].x) < 8)) align = 'right';
		if (!align) continue;
		const top = ts[0].y - ts[0].fs, bottom = ts[ts.length - 1].y + 0.3 * ts[ts.length - 1].fs;
		if (Math.abs((top + bottom) / 2 - (b.y + b.h / 2)) > Math.max(0.18 * b.h, 12)) continue;
		b.align = align;
		b.texts = ts;
		ts.forEach((t) => used.add(t));
		stats.folded += ts.length;
	}

	// Write the YAML.
	// Every part with text gets an id; the text goes to the page as "- **id**: text".
	const ids = new Set();
	const uniqueId = (t, kind, style = '') => {
		let base = style.startsWith('title') && !ids.has('heading') ? 'heading' : slug(t);
		if (!base || /^\d/.test(base) || base === 'title' || base === 'rest') base = `${kind}${base ? `-${base}` : ''}`;
		let id = base, k = 2;
		while (ids.has(id)) id = `${base}-${k++}`;
		ids.add(id);
		return id;
	};
	const pageLines = [];
	const T = (id, head, lines = []) => {
		pageLines.push(`- **${id}**:${head ? ` ${md(head)}` : ''}`);
		for (const l of lines) pageLines.push(`  - ${md(l)}`);
	};
	const out = [];
	const L = (s = '') => out.push(s);
	L(`# Imported from ${file.replace(/\\/g, '/').replace(new RegExp(`^.*\\/(${COURSE_DIR}\\/)`), '$1')} by courseware-import-svg.`);
	for (const h of header) for (const line of h.split('\n')) L(`# ${line.trim()}`);
	L('# Layout only: the texts are in the :::diagram block of the page that shows it (or the gallery),');
	L('# under the ids used here. The importer skips this file from now on, unless run with --overwrite.');
	L();
	L(`size: [${half(VW)}, ${half(VH)}]`);
	L('text: page');
	L();
	L('parts:');
	let blank = false;
	for (const it of items) {
		if (it.t === 'comment') {
			L();
			for (const line of it.text.split('\n')) L(`  # ${line.trim().replace(/=+/g, '').trim() || '-'}`);
			blank = true;
			continue;
		}
		if (it.t === 'text' && used.has(it)) continue;
		if (!blank && (it.t === 'rect')) L();
		blank = false;
		if (it.t === 'rect' && isBand(it)) {
			if (it.label) {
				const id = uniqueId(it.label, 'band');
				L(`  - band: ${q(id)}`);
				T(id, it.label);
			} else L('  - band:');
			L(`    color: ${role(it.st.fill, file) ?? role(it.st.stroke, file) ?? 'mute'}`);
			L(`    at: ${box(it)}`);
			if (dashed(it.st)) L('    dash: true');
		} else if (it.t === 'rect') {
			const fillRole = role(it.st.fill, file);
			const title = it.texts && it.texts[0].style === 'name' ? it.texts[0] : null;
			const lines = (it.texts ?? []).filter((t) => t !== title);
			// Without a bold title, the first line is the title, in its own style.
			const head = title ?? lines.shift();
			if (head) {
				const id = uniqueId(head.text, 'box');
				L(`  - box: ${q(id)}`);
				if (!title) L(`    title: ${head.style}`);
				T(id, head.text, lines.map((t) => t.text));
			} else L('  - box:');
			L(`    color: ${fillRole ?? role(it.st.stroke, file) ?? 'mute'}`);
			L(`    at: ${box(it)}`);
			if (!fillRole) L('    fill: none');
			if (dashed(it.st)) L('    dash: true');
			if (it.align && it.align !== 'center') L(`    align: ${it.align}`);
			// The margin on the aligned side, when it differs from the default (12 units).
			const pad = it.align === 'left' ? half(it.texts[0].x - it.x) : it.align === 'right' ? half(it.x + it.w - it.texts[0].x) : 12;
			if (Math.abs(pad - 12) > 2) L(`    pad: ${pad}`);
			const styles = [...new Set(lines.map((t) => t.style))];
			if (styles.length === 1 && styles[0] !== 'label') L(`    lines: ${styles[0]}`);
			else if (styles.length > 1) L(`    lines: [${lines.map((t) => t.style).join(', ')}]`);
		} else if (it.t === 'text') {
			stats.freeTexts++;
			const id = uniqueId(it.text, 'text', it.style);
			L(`  - text: ${q(id)}`);
			T(id, it.text);
			L(`    style: ${it.style}`);
			L(`    at: [${half(it.x)}, ${half(it.y - it.fs)}]`);
			if (it.anchor !== 'start') L(`    align: ${it.anchor === 'middle' ? 'center' : 'right'}`);
		} else if (it.t === 'path') {
			const c = role(it.st.stroke, file) ?? role(it.st.fill, file) ?? 'ink';
			if (it.closed) {
				L('  - shape:');
				L(`    color: ${it.st.fill && it.st.fill !== 'none' ? (role(it.st.fill, file) ?? c) : c}`);
				L(`    points: ${pts(it.pts)}`);
				if (!it.st.fill || it.st.fill === 'none') L('    fill: none');
			} else {
				L('  - arrow:');
				if (c !== 'mute') L(`    color: ${c}`);
				L(`    path: ${pts(it.pts)}`);
				const head = it.start && it.end ? 'both' : it.end ? 'end' : it.start ? 'start' : 'none';
				if (head !== 'end') L(`    head: ${head}`);
				const sw = num(it.st['stroke-width'], 2.8);
				if (sw >= 4) L(`    weight: ${half(sw)}`);
			}
			if (dashed(it.st)) L('    dash: true');
		} else if (it.t === 'circle') {
			if (it.label) {
				const id = uniqueId(it.label, 'dot');
				L(`  - dot: ${q(id)}`);
				T(id, it.label);
			} else L('  - dot:');
			const c = role(it.st.fill, file);
			L(`    color: ${c ?? role(it.st.stroke, file) ?? 'ink'}`);
			L(`    at: [${half(it.x)}, ${half(it.y)}]`);
			L(`    r: ${half(it.r)}`);
			if (!c) L('    fill: none');
		}
	}
	const yaml = out.join('\n') + '\n';
	parseYaml(yaml); // throws on a quoting mistake
	return { yaml, stats, texts: pageLines };
}

function box(r) {
	return `[${half(r.x)}, ${half(r.y)}, ${half(r.w)}, ${half(r.h)}]`;
}
function pts(p) {
	return `[${p.map(([x, y]) => `[${half(x)}, ${half(y)}]`).join(', ')}]`;
}
function dashed(st) {
	return !!st['stroke-dasharray'] && st['stroke-dasharray'] !== 'none';
}
/** A YAML scalar: plain when that is safe, otherwise double-quoted (JSON is valid YAML). */
function q(s) {
	if (s === '') return '""';
	// Plain only when YAML reads it back as the same string (0x401000 would become a number).
	try {
		if (!/[`"#\[]/.test(s) && parseYaml(`k: ${s}`)?.k === s) return s;
	} catch {}
	return JSON.stringify(s);
}

/* ---------- the files ---------- */
const args = process.argv.slice(2);
const overwrite = args.includes('--overwrite');
const gallery = args.includes('--gallery');
const svgs = [];
(function collect(paths) {
	for (const p of paths) {
		if (statSync(p).isDirectory()) collect(readdirSync(p).map((f) => join(p, f)));
		else if (p.endsWith('.svg')) svgs.push(p);
	}
})(args.filter((a) => !a.startsWith('--')));
if (!svgs.length) {
	console.error('usage: npx courseware-import-svg <svg file or folder>... [--overwrite] [--gallery]');
	process.exit(1);
}

// The course pages (not the gallery), and the :::diagram block of a diagram in them.
const PAGES = (function md(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? md(join(dir, e.name)) : e.name.endsWith('.md') && e.name !== 'gallery.md' ? [join(dir, e.name)] : []));
})('src/content/docs');
function findBlock(lines, name) {
	const start = lines.indexOf(`:::diagram{src="${name}"}`);
	return start < 0 ? null : { start, end: lines.indexOf(':::', start) };
}
/** The page that shows a diagram: { file, lines, start, end }, or null. */
function coursePage(name) {
	for (const file of PAGES) {
		const lines = readFileSync(file, 'utf8').split(/\r?\n/);
		const b = findBlock(lines, name);
		if (b) return { file, lines, ...b };
	}
	return null;
}
/** The part texts of a block: its list items, without the title, rest, controls and story captions. */
const partTexts = (lines) => {
	const out = [];
	let keep = false;
	for (const l of lines) {
		if (/^- /.test(l)) keep = !/^- \*\*(title|rest|[\w-]+\.[\w.-]+)\*\*:/.test(l);
		else if (!/^\s+- /.test(l)) keep = false;
		if (keep) out.push(l);
	}
	return out;
};
// The texts of diagrams that no course page shows live in the gallery: keep them across runs.
const oldGallery = new Map();
if (existsSync('src/content/docs/gallery.md')) {
	const lines = readFileSync('src/content/docs/gallery.md', 'utf8').split(/\r?\n/);
	lines.forEach((l, i) => {
		const m = l.match(/^:::diagram\{src="([\w-]+)"\}$/);
		if (m) oldGallery.set(m[1], partTexts(lines.slice(i + 1, lines.indexOf(':::', i))));
	});
}

const written = [], skipped = [], moved = [], all = [];
const fresh = new Map();
for (const f of svgs.sort()) {
	const name = basename(f, '.svg');
	const target = join(OUT, `${name}.yaml`);
	all.push({ name, src: f.replace(/\\/g, '/').replace(new RegExp(`^.*\\/(${COURSE_DIR}\\/)`), '$1') });
	const old = existsSync(target) ? readFileSync(target, 'utf8') : null;
	const page = coursePage(name);
	// Never overwritten: a file not made by this script (no "Imported from" line), and a diagram whose
	// texts are in a course page already (they would no longer match the new ids).
	if (old !== null && (!overwrite || !old.startsWith('# Imported from') || (page && /^text: page$/m.test(old) && partTexts(page.lines.slice(page.start + 1, page.end)).length))) {
		skipped.push(name);
		continue;
	}
	const { yaml, stats, texts } = importSvg(f);
	writeFileSync(target, yaml);
	written.push(`${name}: ${stats.folded} texts in boxes, ${stats.freeTexts} free${stats.inlineColor ? `, ${stats.inlineColor} colored words` : ''}`);
	if (page) {
		// A course page shows it: its texts go into that block, once.
		const block = page.lines.slice(page.start + 1, page.end);
		const oldTexts = new Set(partTexts(block));
		const keep = block.filter((l) => !oldTexts.has(l));
		const lines = [...page.lines.slice(0, page.start + 1), ...keep, ...texts, ...page.lines.slice(page.end)];
		writeFileSync(page.file, lines.join('\n'));
		moved.push(`${name} -> ${page.file.replace(/\\/g, '/')}`);
	} else fresh.set(name, texts);
}
console.log(`written ${written.length}:\n  ${written.join('\n  ')}`);
if (moved.length) console.log(`texts put into course pages:\n  ${moved.join('\n  ')}`);
if (skipped.length) console.log(`skipped ${skipped.length} (file exists, use --overwrite; hand-made files and diagrams with their texts in a course page are never overwritten): ${skipped.join(', ')}`);
if (unknownColors.size) console.log(`colors without a role (drawn as mute): ${[...unknownColors].map(([c, n]) => `#${c} x${n}`).join(', ')}`);

/** The texts of a diagram for the gallery: from its course page, from this run, or from the gallery. */
function pageTexts(name) {
	if (!/^text: page$/m.test(readFileSync(join(OUT, `${name}.yaml`), 'utf8'))) return [];
	const page = coursePage(name);
	// From a course page: the whole list (stories, tokens and badges too), except its title.
	if (page) return page.lines.slice(page.start + 1, page.end).filter((l, i, all) => (/^- /.test(l) || (/^\s+- /.test(l) && all.slice(0, i).reverse().find((x) => /^- /.test(x)))) && !/^- \*\*title\*\*:/.test(l));
	const t = fresh.get(name) ?? oldGallery.get(name);
	if (!t) console.log(`${name}: "text: page", but no page or gallery entry has its texts`);
	return t ?? [];
}

if (gallery) {
	const page = [
		'---',
		'title: Diagram gallery',
		'description: Every course SVG as a diagram file, above its original, for checking the importer.',
		'pagefind: false',
		'---',
		'',
		'Every SVG of the course, converted by `courseware-import-svg` into a diagram file in `src/diagrams/`. Under each diagram is the original SVG from the live course, for comparison. This page is not in the sidebar and not in the search.',
		'',
	];
	for (const { name, src } of all) {
		page.push(`## ${name}`, '', `From \`${src}\`.`, '', `:::diagram{src="${name}"}`, `- **title**: ${name}`, ...pageTexts(name), ':::', '', `![Original: ${name}](${LIVE}${src})`, '');
	}
	writeFileSync('src/content/docs/gallery.md', page.join('\n'));
	console.log(`gallery: src/content/docs/gallery.md (${all.length} diagrams)`);
}
