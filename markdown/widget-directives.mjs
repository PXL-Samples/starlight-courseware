// Turns a Markdown container directive into a widget placeholder.
//
//   :::scheduler{tasks="3"}
//   Intro text, shown above the widget.
//
//   - **btn.play**: Play
//   - **msg.pick**: Task {task} runs next.
//   :::
//
// The directive name must match a widget of this package (diagram, deck, cast) or a file in the
// site's src/widgets/ (scheduler -> src/widgets/scheduler.ts).
// Attributes become data-props (JSON). A list whose items all start with **key**:
// becomes the widget's texts: each <li> gets data-key="key" and loses the "**key**: " prefix.
// Everything else in the block is rendered as normal Markdown.
// Unknown names are left alone, and Starlight shows them as plain text, so a typo is visible.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { parse } from 'yaml';

const KINDS = ['band', 'box', 'arrow', 'line', 'dot', 'shape', 'note', 'text'];
const reservedKey = (k) => k === 'title' || k === 'rest' || k.includes('.');

/** A diagram with "text: page" takes its texts from this block: every part id needs a text, and
 *  every text a part. Checked here so the build fails, not only the page in the browser. */
function checkDiagram(root, node, children) {
	const src = node.attributes?.src;
	const file = new URL(`src/diagrams/${src}.yaml`, root);
	if (!src || !existsSync(file)) throw new Error(`:::diagram{src="${src ?? ''}"}: no file src/diagrams/${src ?? '<src>'}.yaml`);
	const d = parse(readFileSync(file, 'utf8'));
	if (d?.text !== 'page') return;
	const ids = (d.parts ?? []).map((p) => p[KINDS.find((k) => k in p)]).filter((v) => typeof v === 'string');
	const keys = children.filter((c) => c.data?.hProperties?.class === 'widget-texts').flatMap((l) => l.children.map((i) => i.data.hProperties['data-key']));
	const tokens = Object.entries(d.stories ?? {}).flatMap(([story, steps]) => steps.flatMap((st, n) => (st.token ? [`${story}.${n + 1}.token`] : [])));
	const badges = (d.parts ?? []).flatMap((p) => {
		const id = p[KINDS.find((k) => k in p)];
		return [p.badge, ...Object.values(p.states ?? {}).map((st) => st.badge)].filter(Boolean).map((b) => `${id}.${b}`);
	});
	const missing = [...new Set([...ids, ...tokens, ...badges])].filter((id) => !keys.includes(id));
	const extra = keys.filter((k) => !reservedKey(k) && !ids.includes(k));
	if (missing.length || extra.length)
		throw new Error(`:::diagram{src="${src}"}: ${missing.length ? `no text for ${missing.map((k) => `**${k}**`).join(', ')}` : ''}${missing.length && extra.length ? '; ' : ''}${extra.length ? `no part for ${extra.map((k) => `**${k}**`).join(', ')}` : ''} (src/diagrams/${src}.yaml has "text: page")`);
}

const el = (tagName, properties, children) => ({
	type: 'paragraph',
	data: { hName: tagName, hProperties: properties },
	children,
});

/** "**key**: text" -> [key, paragraph without the prefix], or null. */
function splitKey(item) {
	const p = item.children?.[0];
	if (p?.type !== 'paragraph') return null;
	const [strong, rest, ...more] = p.children;
	if (strong?.type !== 'strong' || strong.children.length !== 1 || strong.children[0].type !== 'text') return null;
	if (rest?.type !== 'text' || !rest.value.startsWith(':')) return null;
	const value = rest.value.slice(1).trimStart();
	const children = value ? [{ ...rest, value }, ...more] : more;
	return [strong.children[0].value, { ...p, children }];
}

function textList(node) {
	if (node.type !== 'list' || node.children.length === 0) return node;
	const items = node.children.map((item) => [item, splitKey(item)]);
	if (items.some(([, split]) => split === null)) return node;
	return {
		...node,
		data: { hProperties: { class: 'widget-texts' } },
		children: items.map(([item, [key, p]]) => ({
			...item,
			data: { hProperties: { 'data-key': key } },
			children: [p, ...item.children.slice(1)],
		})),
	};
}

/** The widgets of this package. */
const BUILTIN = ['diagram', 'deck', 'cast'];

/** root: the URL of the site's folder (with a trailing slash). */
export function widgetDirectives({ root }) {
	const dir = new URL('src/widgets/', root);
	// Looked up on every block, so a new widget file works without restarting the dev server.
	// Astro caches rendered pages: after adding a widget file, save the page that uses it once more.
	const isWidget = (name) => !name.startsWith('_') && (BUILTIN.includes(name) || (existsSync(dir) && readdirSync(dir).includes(`${name}.ts`)));
	return {
		name: 'widget-directives',
		containerDirective(node) {
			if (!isWidget(node.name)) return;
			const children = node.children.map(textList);
			if (node.name === 'diagram') checkDiagram(root, node, children);
			if (node.name === 'cast') {
				const src = node.attributes?.src;
				if (!src || !existsSync(new URL(`public/casts/${src}.cast`, root))) throw new Error(`:::cast{src="${src ?? ''}"}: no file public/casts/${src ?? '<src>'}.cast`);
			}
			return el('div', { class: 'widget', 'data-widget': node.name, 'data-props': JSON.stringify(node.attributes ?? {}) }, children);
		},
	};
}
