// The glossary: src/content/docs/glossary.md (another slug: courseware({ glossary: 'terms' })) lists terms as "- **term**: definition"
// (a term in backticks, **`task_struct`**, is a code term). On every other page the first use of
// each term becomes a link to its entry, with the definition for the hover popup
// (client/glossary.ts). Text in headings, links and ::: blocks is left alone.
// Plurals count: "system calls" uses "system call". A code term matches `task_struct` in code
// and task_struct in text.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plain = (md) => md.replace(/`([^`]*)`/g, '$1').replace(/\*\*([^*]*)\*\*/g, '$1');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function readTerms(file) {
	const terms = [];
	for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
		const m = line.match(/^- \*\*(`?)([^`*]+)\1\*\*: (.+)$/);
		if (m) terms.push({ term: m[2], code: !!m[1], def: plain(m[3]), id: slug(m[2]) });
	}
	// Longer terms first, so "kernel module" wins over "kernel mode" style overlaps.
	return terms.sort((a, b) => b.term.length - a.term.length);
}

/** file: the URL of the glossary page; base: the site's base path with a slash at the end; page: its slug. */
export function glossary({ file, base, page = 'glossary' }) {
	const path = fileURLToPath(file);
	return (doc) => {
		const self = doc.fileURL && fileURLToPath(doc.fileURL) === path;
		if (self) {
			// The glossary itself: every entry gets an id to link to.
			return {
				name: 'glossary-ids',
				listItem(node, ctx) {
					const strong = node.children[0]?.children?.[0];
					if (strong?.type !== 'strong') return;
					ctx.setProperty(node, 'data', { hProperties: { id: slug(ctx.textContent(strong)) } });
				},
			};
		}
		const terms = readTerms(path);
		const used = new Set();
		const href = (t) => `${base}${page}/#${t.id}`;
		const link = (t, children) => ({ type: 'link', url: href(t), title: null, data: { hProperties: { class: 'gloss', 'data-def': t.def, 'data-term': t.term } }, children });
		const skip = (node, ctx) => {
			for (let p = ctx.parent(node); p; p = ctx.parent(p)) if (p.type === 'heading' || p.type === 'link' || p.type === 'containerDirective' || p.type === 'leafDirective') return true;
			return false;
		};
		return {
			name: 'glossary',
			inlineCode(node, ctx) {
				const t = terms.find((t) => t.code && !used.has(t.id) && node.value === t.term);
				if (!t || skip(node, ctx)) return;
				used.add(t.id);
				ctx.replaceNode(node, link(t, [{ type: 'inlineCode', value: node.value }]));
			},
			text(node, ctx) {
				const open = terms.filter((t) => !used.has(t.id));
				if (!open.length || skip(node, ctx)) return;
				// The earliest term in this text node; the rest of the node is checked again on the next term.
				let best = null;
				for (const t of open) {
					const re = new RegExp(`(?<![\\w-])${esc(t.term)}(?:s|es)?(?![\\w-])`, t.code || /[A-Z]{2}/.test(t.term) ? '' : 'i');
					const m = re.exec(node.value);
					if (m && (!best || m.index < best.m.index)) best = { t, m };
				}
				if (!best) return;
				const out = [];
				let rest = node.value;
				let found = best;
				while (found) {
					const { t, m } = found;
					used.add(t.id);
					if (m.index) out.push({ type: 'text', value: rest.slice(0, m.index) });
					out.push(link(t, [{ type: 'text', value: m[0] }]));
					rest = rest.slice(m.index + m[0].length);
					found = null;
					for (const u of terms.filter((u) => !used.has(u.id))) {
						const re = new RegExp(`(?<![\\w-])${esc(u.term)}(?:s|es)?(?![\\w-])`, u.code || /[A-Z]{2}/.test(u.term) ? '' : 'i');
						const n = re.exec(rest);
						if (n && (!found || n.index < found.m.index)) found = { t: u, m: n };
					}
				}
				if (rest) out.push({ type: 'text', value: rest });
				ctx.replaceNode(node, out);
			},
		};
	};
}
