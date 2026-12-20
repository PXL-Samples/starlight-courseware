// A diagram from a YAML file in src/diagrams/: :::diagram{src="kernel-stack"}.
// The block in the Markdown holds the title, the rest caption, the story names and the step
// captions. The labels of the picture are in the YAML file, or, when it says "text: page", in the
// block too: "- **id**: text", with nested items as the lines under it.
import { texts, stage, props } from './_kit';
import { readDiagram, mountDiagram, type PageText } from './_diagram';

function pageText(el: HTMLElement): PageText {
	const map: PageText = new Map();
	for (const li of el.querySelectorAll<HTMLElement>('.widget-texts > li[data-key]')) {
		const head = li.cloneNode(true) as HTMLElement;
		head.querySelectorAll(':scope > ul').forEach((u) => u.remove());
		const p = head.children.length === 1 && head.firstElementChild?.tagName === 'P' ? head.firstElementChild : head;
		const lines = [...li.querySelectorAll<HTMLElement>(':scope > ul > li')].map((l) => l.innerHTML.trim());
		map.set(li.dataset.key!, { head: p.innerHTML.trim(), lines });
	}
	return map;
}

// The site's diagram files (YAML, parsed at build time by markdown/yaml.mjs).
const files = import.meta.glob<unknown>('/src/diagrams/*.yaml', { import: 'default' });

export default async function diagram(el: HTMLElement) {
	const src = props(el).src;
	const load = files[`/src/diagrams/${src}.yaml`];
	if (!load) throw new Error(`no diagram file src/diagrams/${src}.yaml`);
	const d = readDiagram(await load(), `src/diagrams/${src}.yaml`, pageText(el));
	mountDiagram(el, texts(el), stage(el), d);
}
