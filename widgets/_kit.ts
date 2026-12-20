// Shared helpers for the widgets. A widget owns its behavior; every sentence a student reads
// comes from the widget's Markdown block (the **key**: list), read here with texts().
// Drawing lives in _canvas.ts.

export type Texts = {
	/** The text as HTML, with {name} placeholders filled in. */
	html(key: string, vars?: Record<string, string | number>): string;
	/** The same text as plain text, for canvas labels and button captions. */
	plain(key: string, vars?: Record<string, string | number>): string;
};

/** Reads the **key**: list of the widget block. A missing key shows as [key], so it is easy to spot. */
export function texts(el: HTMLElement): Texts {
	const map = new Map<string, string>();
	for (const li of el.querySelectorAll<HTMLElement>('.widget-texts > li[data-key]')) {
		const inner = li.children.length === 1 && li.firstElementChild?.tagName === 'P' ? li.firstElementChild.innerHTML : li.innerHTML;
		map.set(li.dataset.key!, inner.trim());
	}
	const fill = (s: string, vars: Record<string, string | number> = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
	const html = (key: string, vars?: Record<string, string | number>) => {
		const s = map.get(key);
		if (s === undefined) console.warn(`widget ${el.dataset.widget}: no text for "${key}"`);
		return fill(s ?? `[${key}]`, vars);
	};
	const scratch = document.createElement('div');
	const plain = (key: string, vars?: Record<string, string | number>) => {
		scratch.innerHTML = html(key, vars);
		return scratch.textContent ?? '';
	};
	return { html, plain };
}

/** The attributes of the directive, for example :::scheduler{tasks="3"} gives { tasks: "3" }. */
export function props(el: HTMLElement): Record<string, string> {
	return JSON.parse(el.dataset.props || '{}');
}

/** Adds the widget's stage (picture plus controls) after the intro text. */
export function stage(el: HTMLElement): HTMLElement {
	const s = document.createElement('div');
	s.className = 'widget-stage';
	const list = el.querySelector('.widget-texts');
	el.insertBefore(s, list);
	return s;
}

/** A button whose caption comes from the texts. */
export function button(parent: Element, caption: string, onClick: () => void, o: { kind?: 'primary' | 'plain' } = {}): HTMLButtonElement {
	const b = document.createElement('button');
	b.type = 'button';
	b.className = `widget-btn${o.kind === 'primary' ? ' widget-btn--primary' : ''}`;
	b.textContent = caption;
	b.addEventListener('click', onClick);
	parent.appendChild(b);
	return b;
}

/** A row for buttons or sliders. */
export function row(parent: Element, cls = ''): HTMLDivElement {
	const d = document.createElement('div');
	d.className = `widget-row ${cls}`.trim();
	parent.appendChild(d);
	return d;
}

/** The message line under the picture, filled with HTML from the texts. */
export function message(parent: Element): (html: string) => void {
	const p = document.createElement('p');
	p.className = 'widget-msg';
	p.setAttribute('aria-live', 'polite');
	parent.appendChild(p);
	return (html) => {
		p.innerHTML = html;
	};
}
