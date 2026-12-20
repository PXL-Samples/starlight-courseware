// Layout blocks for plain Markdown pages, instead of Starlight's MDX components:
//
//   :::steps                   a numbered list shown as steps (each item: a sentence, then its command)
//   1. Load the module
//      ```bash
//      sudo modprobe dummy
//      ```
//   :::
//
//   ::::tabs                   one panel per :::tab; the same label is chosen on every tab group of
//   :::tab{label="Fedora"}     the site, and the choice is remembered
//   ...
//   :::
//   ::::
//
//   :::filetree                a nested list: the first word of an item is the name (a name ending in
//   - /proc/                   "/" is a folder), the rest a remark; `code` names are allowed
//     - `<pid>/` one folder per process
//   :::
//
//   :::figure{width="60%"}     a photo or screenshot with its caption under it; width is optional
//   ![A legacy BIOS setup screen](./images/bios-setup-utility.png)
//
//   Legacy BIOS utility screen
//   :::
//
//   :::video{youtube="FDiapbD0Xfg" start="42"}    a YouTube video (youtube-nocookie) with its caption
//   Minecraft RISC CPU                            under it; the caption is also the frame's title
//   :::
//
//   ::::slide{layout="split"}  one slide of a deck (widgets/deck.ts presents them). The first
//   ## Switches                heading is the slide title; paragraphs of images, videos and widgets
//   - text                     are the pictures, the rest is the text. An image's title becomes its
//   ![A switch](./images/x.png "Caption")   caption. Layouts: split (text left, pictures right,
//   ::::                       the default), wide (pictures under the text), media (only pictures),
//                              title, center. text="60%" sets the text column of split;
//                              size="small" makes dense text smaller; cols="2" puts the pictures
//                              in a grid of 2 columns; lead makes the first picture of the grid
//                              twice as big; exam marks exam material.
//
// The text stays Markdown; client/tabs.ts makes the tabs clickable, styles/layout.css
// draws them.

const el = (tagName, properties, children) => ({
	type: 'paragraph',
	data: { hName: tagName, hProperties: properties },
	children,
});

function tab(node) {
	const label = node.attributes?.label;
	if (!label) throw new Error(':::tab needs a label: :::tab{label="Fedora"}');
	return el('div', { class: 'tab-panel', 'data-label': label }, node.children);
}

/** A file tree item: name (and remark) in the first paragraph, children in a nested list. */
function treeItem(item) {
	const [p, ...rest] = item.children;
	if (p?.type !== 'paragraph') return item;
	let name, remark;
	const [first, ...more] = p.children;
	if (first?.type === 'inlineCode') {
		name = first.value;
		remark = more;
	} else if (first?.type === 'text') {
		const m = first.value.match(/^(\S+)\s*([\s\S]*)$/);
		name = m[1];
		remark = [...(m[2] ? [{ type: 'text', value: m[2] }] : []), ...more];
	} else return item;
	const dir = name.endsWith('/') || rest.some((c) => c.type === 'list');
	const children = [el('span', { class: 'ft-name' }, [{ type: 'text', value: name }])];
	if (remark.length) children.push(el('span', { class: 'ft-note' }, remark));
	return {
		...item,
		data: { hProperties: { class: dir ? 'ft-dir' : 'ft-file' } },
		children: [{ ...p, children }, ...rest.map((c) => (c.type === 'list' ? treeList(c) : c))],
	};
}
const treeList = (list) => ({ ...list, children: list.children.map(treeItem) });

const plainText = (nodes) => nodes.map((n) => (n.type === 'text' || n.type === 'inlineCode' ? n.value : plainText(n.children ?? []))).join('');

function video(node) {
	const id = node.attributes?.youtube;
	if (!id || !/^[\w-]{6,}$/.test(id)) throw new Error(':::video needs a YouTube id: :::video{youtube="FDiapbD0Xfg"}');
	const caption = node.children.flatMap((c) => (c.type === 'paragraph' ? c.children : []));
	const title = plainText(caption).trim();
	if (!title) throw new Error(`:::video{youtube="${id}"} needs a caption: it is also the title of the video frame`);
	const start = node.attributes?.start ? `?start=${parseInt(node.attributes.start, 10)}` : '';
	const frame = {
		type: 'paragraph',
		data: { hName: 'iframe', hProperties: { src: `https://www.youtube-nocookie.com/embed/${id}${start}`, title, loading: 'lazy', allow: 'encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' } },
		children: [],
	};
	return el('figure', { class: 'course-video' }, [el('div', { class: 'course-video-frame' }, [frame]), el('figcaption', {}, caption)]);
}

const isImages = (c) => c.type === 'paragraph' && c.children.some((k) => k.type === 'image') && c.children.every((k) => k.type === 'image' || (k.type === 'text' && !k.value.trim()) || k.type === 'break');
const cls = (c) => String(c.data?.hProperties?.class ?? '');
const isMedia = (c) => isImages(c) || /\b(widget|course-video|course-figure)\b/.test(cls(c)) || (c.type === 'containerDirective' && ['video', 'figure', 'diagram', 'cast'].includes(c.name));

/** An image paragraph as one figure per image, the image's title as its caption. */
function slideFigures(p) {
	return p.children
		.filter((k) => k.type === 'image')
		.map((img) => {
			const cap = img.title;
			const pic = { type: 'paragraph', children: [{ ...img, title: null }] };
			return el('figure', { class: 'slide-fig' }, [pic, ...(cap ? [el('figcaption', {}, [{ type: 'text', value: cap }])] : [])]);
		});
}

const LAYOUTS = ['split', 'wide', 'media', 'title', 'center'];

function slide(node) {
	const a = node.attributes ?? {};
	const layout = a.layout ?? 'split';
	if (!LAYOUTS.includes(layout)) throw new Error(`::::slide: unknown layout "${layout}" (use ${LAYOUTS.join(', ')})`);
	const kids = node.children.map((c) => (c.type === 'containerDirective' && c.name === 'video' ? video(c) : c));
	const hIndex = kids.findIndex((c) => c.type === 'heading');
	const heading = hIndex >= 0 ? kids[hIndex] : null;
	const rest = kids.filter((_, i) => i !== hIndex);
	const media = rest.filter(isMedia).flatMap((c) => (isImages(c) ? slideFigures(c) : [c]));
	const text = rest.filter((c) => !isMedia(c));
	const body = [];
	if (text.length) body.push(el('div', { class: 'slide-text' }, text));
	if (media.length) body.push(el('div', { class: `slide-media${a.cols ? ' slide-media--grid' : ''}` }, media));
	const style = [a.text ? `--slide-text: ${a.text}` : '', a.cols ? `--slide-cols: ${parseInt(a.cols, 10)}` : ''].filter(Boolean).join('; ');
	const props = {
		class: `slide slide--${layout}${a.size === 'small' ? ' slide--small' : ''}${a.lead !== undefined ? ' slide--lead' : ''}${media.length && text.length ? '' : ' slide--single'} not-content`,
		...(a.exam !== undefined ? { 'data-exam': '' } : {}),
		...(style ? { style } : {}),
	};
	return el('section', props, [...(heading ? [el('header', { class: 'slide-head' }, [heading])] : []), el('div', { class: 'slide-body' }, body)]);
}

export function layoutDirectives() {
	return {
		name: 'layout-directives',
		containerDirective(node) {
			if (node.name === 'steps') {
				if (!node.children.some((c) => c.type === 'list' && c.ordered)) throw new Error(':::steps needs a numbered list (1. ...)');
				return el('div', { class: 'steps' }, node.children);
			}
			if (node.name === 'tabs') {
				const panels = node.children.filter((c) => c.type === 'containerDirective' && c.name === 'tab');
				if (!panels.length) throw new Error('::::tabs needs :::tab{label="..."} blocks inside');
				return el('div', { class: 'tabs' }, node.children.map((c) => (c.type === 'containerDirective' && c.name === 'tab' ? tab(c) : c)));
			}
			if (node.name === 'tab') return tab(node);
			if (node.name === 'figure') {
				const [pic, ...cap] = node.children;
				const hasImage = pic?.type === 'paragraph' && pic.children.some((c) => c.type === 'image');
				if (!hasImage) throw new Error(':::figure starts with an image: ![alt](./images/file.png)');
				const width = node.attributes?.width;
				const props = { class: 'course-figure', ...(width ? { style: `--figure-width: ${width}` } : {}) };
				const caption = cap.flatMap((c) => (c.type === 'paragraph' ? c.children : []));
				return el('figure', props, [pic, ...(caption.length ? [el('figcaption', {}, caption)] : [])]);
			}
			if (node.name === 'slide') return slide(node);
			if (node.name === 'video') return video(node);
			if (node.name === 'filetree') {
				return el('div', { class: 'filetree not-content' }, node.children.map((c) => (c.type === 'list' ? treeList(c) : c)));
			}
		},
	};
}
