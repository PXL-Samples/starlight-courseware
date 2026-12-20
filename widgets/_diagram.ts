// Diagrams as data. A YAML file in src/diagrams/ lists the parts of a picture (bands, boxes,
// arrows, lines, dots, shapes, notes, texts) and, optionally, stories that run step by step on
// top of it. Shapes are drawn on a canvas; every text is real HTML laid over it, so students can
// select it, find it with Ctrl-F, and screen readers read it. Colors follow the site theme
// (--fig-*). The format is described in src/diagrams/README.md; it grows when a diagram needs
// something new: add the field here, in the README, and in scripts/import-svg.mjs if it applies.
// With "text: page" the file holds only ids, layout and styles, and every text is in the page's
// Markdown block under the part's id (see PageText).
import type { Texts } from './_kit';
import { storyFrame, node, arrow, rr, pulse, along, ease, chipIcon, ramIcon, diskIcon, nicIcon, type Pal, type Pt, type Step, type Story } from './_canvas';

/* ---------- the format ---------- */
const KINDS = ['band', 'box', 'arrow', 'line', 'dot', 'shape', 'note', 'text'] as const;
type Kind = (typeof KINDS)[number];
/** Color roles of the site theme. */
const COLORS = ['ink', 'mute', 'user', 'kernel', 'hw', 'net', 'cfg', 'hi', 'bad', 'good', 'plain'] as const;
/** Text styles: sizes of the house style, plus modifiers and color roles. */
const STYLES = ['title', 'head', 'name', 'label', 'small', 'mono', 'bold', 'normal', 'italic', ...COLORS] as const;
type N = number | string;
/** A point: "id" (center of a part), "id.top" / ".bottom" / ".left" / ".right", or [x, y] where
 *  x and y are numbers or part ids ("vfs" is the center of vfs on that axis, "vfs.left" its edge). */
type PointSpec = string | [N, N];

/** title: another title for a box in a state, HTML from the page; empty is the box's own title. */
type Look = { color: string; cross: boolean; badge: string; badgeColor: string; title: string };
type Line = { style: string; text: string };

type Part = {
	kind: Kind;
	text: string;
	/** The text is HTML from the page's Markdown, not a label written in the YAML. */
	html: boolean;
	/** Dims in a story step that does not focus its id. */
	dim: boolean;
	id?: string;
	with: string[];
	at: number[];
	sub: string;
	lines: Line[];
	style: string;
	/** A box title in a text style (title: small) instead of the bold box title. */
	titleStyle: string;
	mono: boolean;
	icon: string;
	size?: number;
	path: Pt[];
	head: 'end' | 'start' | 'both' | 'none';
	weight?: number;
	labelAt?: Pt;
	align: 'left' | 'right' | 'center';
	width?: number;
	pad?: number;
	dash: boolean;
	fill: boolean;
	r: number;
	look: Look;
	states: Record<string, Partial<Look>>;
	/** A logic circuit: a switch the reader flips with a click, or an expression over switches. */
	logic?: Logic;
	/** Show the logic value (0 or 1) in the badge. */
	digit: boolean;
};

/** "logic: input" is a switch (value: 1 starts it on); any other text is an expression such as
 *  "a & b" or "a ^ (b | !c)" over the ids of other logic parts, with 0 and 1 as constants.
 *  A part that is 1 takes its state "on" (green when it has none), a part that is 0 its state "off". */
type Expr = { op: 'id'; id: string } | { op: 'const'; v: 0 | 1 } | { op: '!'; a: Expr } | { op: '&' | '|' | '^'; a: Expr; b: Expr };
type Logic = { input: true; start: 0 | 1 } | { input: false; expr: Expr; src: string };

/** Parses "a & (b | !c)": ! binds first, then &, then ^, then |, as in C. */
function parseExpr(src: string, fail: (m: string) => never): Expr {
	const toks = src.match(/[A-Za-z0-9_-]+|[&|^!()]|\S/g) ?? [];
	let i = 0;
	const take = (t?: string) => {
		const v = toks[i++];
		if (t && v !== t) fail(`logic "${src}": expected "${t}"${v ? ` but found "${v}"` : ' at the end'}`);
		return v;
	};
	const bin = (op: '&' | '|' | '^', next: () => Expr) => (): Expr => {
		let a = next();
		while (toks[i] === op) {
			take();
			a = { op, a, b: next() };
		}
		return a;
	};
	const atom = (): Expr => {
		const t = take();
		if (t === '!') return { op: '!', a: atom() };
		if (t === '(') {
			const e = or();
			take(')');
			return e;
		}
		if (t === '0' || t === '1') return { op: 'const', v: t === '1' ? 1 : 0 };
		if (t && /^[A-Za-z0-9_-]+$/.test(t)) return { op: 'id', id: t };
		return fail(`logic "${src}": unexpected ${t ? `"${t}"` : 'end'}`);
	};
	const and = bin('&', atom);
	const xor = bin('^', and);
	const or: () => Expr = bin('|', xor);
	const e = or();
	if (i < toks.length) fail(`logic "${src}": unexpected "${toks[i]}"`);
	return e;
}

const exprIds = (e: Expr): string[] => (e.op === 'id' ? [e.id] : e.op === 'const' ? [] : e.op === '!' ? exprIds(e.a) : [...exprIds(e.a), ...exprIds(e.b)]);

type DStep = Step & {
	set: Record<string, string>;
	setAt: number;
	glow: string[];
	pulse?: Pt;
	token?: { text: string; color: string; path: Pt[] };
};

/** Texts from the page: "- **id**: head" with nested items as the lines under it, all HTML. */
export type PageText = Map<string, { head: string; lines: string[] }>;
/** Keys of the block that are not parts: the figure title, the rest caption, the controls, the stories. */
export const reservedKey = (k: string) => k === 'title' || k === 'rest' || k.includes('.');

export type Diagram = { VW: number; VH: number; parts: Part[]; stories: { key: string; steps: DStep[] }[] };

type Raw = Record<string, unknown>;

/** HTML from the page as plain text, for the token, which is drawn as text only. */
function plain(h: string): string {
	const d = document.createElement('div');
	d.innerHTML = h;
	return d.textContent ?? '';
}

/** Checks a parsed YAML file and turns it into a Diagram; every mistake names the file and the part. */
export function readDiagram(raw: unknown, file: string, page: PageText = new Map()): Diagram {
	const fail = (msg: string): never => {
		throw new Error(`${file}: ${msg}`);
	};
	const r = raw as Raw;
	const size = r.size as number[];
	if (!Array.isArray(size) || size.length !== 2) fail('size must be [width, height]');
	if (!Array.isArray(r.parts)) fail('parts must be a list');
	const rawParts = r.parts as Raw[];
	const fromPage = r.text === 'page';
	if (r.text !== undefined && !fromPage) fail('text can only be "page"');
	if (fromPage) {
		// The value after the kind is the id: "box: demand". Its text is under **demand** in the page.
		const used = new Set<string>();
		rawParts.forEach((p, i) => {
			const kind = KINDS.find((k) => k in p);
			const v = kind ? p[kind] : undefined;
			if (v == null) return;
			const where = `part ${i + 1} (${kind} ${v})`;
			if (p.id !== undefined) fail(`${where}: with "text: page" the value after ${kind} is the id; remove id`);
			if (typeof v !== 'string' || reservedKey(v)) fail(`${where}: "${v}" cannot be an id (no dots, not title or rest)`);
			if (!page.has(v)) fail(`${where}: the page has no text "- **${v}**: ..." for it`);
			used.add(v);
			p.id = v;
		});
		for (const k of page.keys()) if (!reservedKey(k) && !used.has(k)) fail(`the page has a text "${k}" but no part has that id`);
	}

	// Rectangles of the parts with an id, for points such as "vfs.top".
	const rects = new Map<string, number[]>();
	for (const p of rawParts) if (typeof p.id === 'string' && Array.isArray(p.at) && p.at.length === 4) rects.set(p.id, p.at as number[]);
	const rect = (id: string) => rects.get(id) ?? fail(`no part with id "${id}" and a box position`);
	const axis = (v: N, horizontal: boolean): number => {
		if (typeof v === 'number') return v;
		const [id, side] = v.split('.');
		const [x, y, w, h] = rect(id);
		if (horizontal) return side === 'left' ? x : side === 'right' ? x + w : side ? fail(`"${v}": use .left or .right for x`) : x + w / 2;
		return side === 'top' ? y : side === 'bottom' ? y + h : side ? fail(`"${v}": use .top or .bottom for y`) : y + h / 2;
	};
	const point = (s: PointSpec): Pt => {
		if (Array.isArray(s)) return [axis(s[0], true), axis(s[1], false)];
		const [id, side] = String(s).split('.');
		const [x, y, w, h] = rect(id);
		const c: Record<string, Pt> = { '': [x + w / 2, y + h / 2], top: [x + w / 2, y], bottom: [x + w / 2, y + h], left: [x, y + h / 2], right: [x + w, y + h / 2] };
		return c[side ?? ''] ?? fail(`"${s}": unknown side "${side}"`);
	};
	const path = (v: unknown, where: string, min = 2) => (Array.isArray(v) && v.length >= min ? (v as PointSpec[]).map(point) : fail(`${where}: needs at least ${min} points`));
	const color = (v: unknown, def: string, where: string) => {
		const c = String(v ?? def);
		return (COLORS as readonly string[]).includes(c) ? c : fail(`${where}: unknown color "${c}" (use ${COLORS.join(', ')})`);
	};
	const style = (v: unknown, where: string) => {
		const s = String(v ?? '').trim();
		for (const t of s.split(/\s+/).filter(Boolean)) if (!(STYLES as readonly string[]).includes(t)) fail(`${where}: unknown text style "${t}" (use ${STYLES.join(', ')})`);
		return s;
	};

	// Ids that a story names: in page mode these dim too, whatever their kind.
	const storyIds = new Set(Object.values((r.stories as Record<string, Raw[]>) ?? {}).flatMap((steps) => steps.flatMap((st) => [...((st.focus as string[]) ?? []), ...((st.glow as string[]) ?? []), ...Object.keys((st.set as Raw) ?? {})])));
	const parts = rawParts.map((p, i): Part => {
		const kind = KINDS.find((k) => k in p) ?? fail(`part ${i + 1} has none of ${KINDS.join(', ')}`);
		const where = `part ${i + 1} (${kind}${p.id ? ` ${p.id}` : ''})`;
		const at = (p.at as number[]) ?? [];
		if ((kind === 'band' || kind === 'box') && at.length !== 4) fail(`${where}: at must be [x, y, width, height]`);
		if ((kind === 'note' || kind === 'text' || kind === 'dot') && at.length !== 2) fail(`${where}: at must be [x, y]`);
		const defColor = kind === 'arrow' || kind === 'line' || kind === 'note' ? 'mute' : 'ink';
		// With "text: page" a badge names its text in the page: "badge: kernel" is "- **cpu.kernel**: kernel mode".
		const badgeText = (v: unknown) => {
			if (v == null || v === '') return '';
			if (!fromPage) return String(v);
			const key = `${p.id}.${v}`;
			return plain(page.get(key)?.head ?? fail(`${where}: the page has no "- **${key}**: ..." for the badge`));
		};
		// A state's title names its text the same way: "title: running" is "- **nfsd.running**: nfsd: running".
		const stateTitle = (v: unknown) => {
			if (kind !== 'box') fail(`${where}: only a box can change its title in a state`);
			if (!fromPage) return String(v);
			const key = `${p.id}.${v}`;
			return page.get(key)?.head ?? fail(`${where}: the page has no "- **${key}**: ..." for the title`);
		};
		const look: Look = { color: color(p.color, defColor, where), cross: false, badge: badgeText(p.badge), badgeColor: color(p['badge-color'], 'mute', where), title: '' };
		const states: Part['states'] = {};
		for (const [name, s] of Object.entries((p.states as Record<string, Raw>) ?? {})) {
			states[name] = { ...(s.color ? { color: color(s.color, '', where) } : {}), ...(s.cross ? { cross: true } : {}), ...(s.badge ? { badge: badgeText(s.badge) } : {}), ...(s['badge-color'] ? { badgeColor: color(s['badge-color'], '', where) } : {}), ...(s.title ? { title: stateTitle(s.title) } : {}) };
		}
		const pt = fromPage && p.id ? page.get(p.id as string) : undefined;
		if (pt && p.sub !== undefined) fail(`${where}: with "text: page" the second line is a nested item in the page, not sub`);
		// From the page: "lines" only names the styles, one for all lines or one per line.
		const lineStyles = typeof p.lines === 'string' ? [p.lines] : ((p.lines as string[]) ?? ['label']);
		const pageLines = (pt?.lines ?? []).map((text, n): Line => ({ style: style(lineStyles[Math.min(n, lineStyles.length - 1)], where), text }));
		const lines = pt ? pageLines : ((p.lines as unknown[]) ?? []).map((l): Line => {
			if (typeof l === 'string') return { style: 'label', text: l };
			const [k, v] = Object.entries(l as Raw)[0] ?? fail(`${where}: an empty line`);
			return { style: style(k, where), text: String(v ?? '') };
		});
		return {
			kind,
			// A text part from the page takes its nested items as more lines of the same text.
			// From the page, an arrow or line takes its first nested item as its second line (sub), a
			// text or note takes them as more lines of the same text.
			text: pt ? (kind === 'box' || kind === 'arrow' || kind === 'line' ? pt.head : [pt.head, ...pt.lines].filter(Boolean).join('<br>')) : p[kind] == null ? '' : String(p[kind]),
			html: !!pt,
			// From the page every text has an id, but a title, band or arrow label only dims with "with".
			dim: !!p.id && (!fromPage || kind === 'box' || kind === 'dot' || kind === 'shape' || storyIds.has(p.id as string)),
			id: p.id as string | undefined,
			with: (p.with as string[]) ?? [],
			at,
			sub: pt && (kind === 'arrow' || kind === 'line') ? (pt.lines[0] ?? '') : p.sub == null ? '' : String(p.sub),
			lines,
			style: style(p.style, where),
			titleStyle: kind === 'box' ? style(p.title, where) : '',
			mono: !!p.mono,
			icon: String(p.icon ?? ''),
			size: p.size as number | undefined,
			path: kind === 'arrow' || kind === 'line' ? path(p.path, where) : kind === 'shape' ? path(p.points, where, 3) : [],
			head: (p.head as Part['head']) ?? (kind === 'arrow' ? 'end' : 'none'),
			weight: p.weight as number | undefined,
			labelAt: p['label-at'] ? point(p['label-at'] as PointSpec) : undefined,
			align: (p.align as Part['align']) ?? (kind === 'box' ? 'center' : 'left'),
			width: p.width as number | undefined,
			pad: p.pad as number | undefined,
			dash: !!p.dash,
			fill: p.fill !== 'none' && p.fill !== false,
			r: (p.r as number) ?? 11,
			look,
			states,
			logic: p.logic === undefined ? undefined : p.logic === 'input' ? { input: true, start: p.value === 1 ? 1 : 0 } : { input: false, expr: parseExpr(String(p.logic), (m) => fail(`${where}: ${m}`)), src: String(p.logic) },
			digit: !!p.digit,
		};
	});
	// Styles in [text]{style} spans must exist, like every other style.
	for (const [i, p] of parts.entries()) {
		for (const t of [p.text, p.sub, ...p.lines.map((l) => l.text)]) for (const m of t.matchAll(/\]\{([^}]*)\}/g)) style(m[1], `part ${i + 1} (${p.kind}${p.id ? ` ${p.id}` : ''})`);
	}
	const ids = new Set<string>();
	for (const p of parts) if (p.id) ids.has(p.id) ? fail(`two parts have the id "${p.id}"`) : ids.add(p.id);
	const logicIds = new Set(parts.filter((p) => p.logic && p.id).map((p) => p.id!));
	for (const [i, p] of parts.entries()) {
		const where = `part ${i + 1} (${p.kind}${p.id ? ` ${p.id}` : ''})`;
		if (p.logic?.input && (p.kind !== 'box' || !p.id)) fail(`${where}: a logic input must be a box with an id`);
		if (p.logic && !p.logic.input) for (const id of exprIds(p.logic.expr)) if (!logicIds.has(id)) fail(`${where}: logic "${p.logic.src}" names "${id}", which is no logic part`);
		if (p.digit && (!p.logic || p.kind !== 'box')) fail(`${where}: digit needs a box with logic`);
	}
	if (logicIds.size) logicValues(parts, new Map(), fail);
	for (const [i, p] of parts.entries()) for (const id of p.with) if (!ids.has(id)) fail(`part ${i + 1} (${p.kind}${p.id ? ` ${p.id}` : ''}): "with" names "${id}", but no part has that id`);

	const stories = Object.entries((r.stories as Record<string, Raw[]>) ?? {}).map(([key, steps]) => ({
		key,
		steps: steps.map((s, n): DStep => {
			const where = `story ${key}, step ${n + 1}`;
			const focus = (s.focus as string[]) ?? undefined;
			for (const id of [...(focus ?? []), ...((s.glow as string[]) ?? []), ...Object.keys((s.set as Raw) ?? {})]) if (!ids.has(id)) fail(`${where}: no part with id "${id}"`);
			for (const [id, st] of Object.entries((s.set as Record<string, string>) ?? {})) {
				const part = parts.find((p) => p.id === id)!;
				if (st !== 'default' && !(st in part.states)) fail(`${where}: part "${id}" has no state "${st}"`);
			}
			const tok = s.token as Raw | undefined;
			// With "text: page" the token's text is in the page too: "- **write.2.token**: rax = 1".
			const tokKey = `${key}.${n + 1}.token`;
			if (tok && fromPage && tok.text !== undefined) fail(`${where}: put the token text in the page as "- **${tokKey}**: ..."`);
			const tokenText = !tok ? '' : fromPage ? plain(page.get(tokKey)?.head ?? fail(`${where}: the page has no "- **${tokKey}**: ..." for the token`)) : String(tok.text ?? '');
			return {
				cap: `${key}.${n + 1}`,
				dur: s.dur as number | undefined,
				focus,
				set: (s.set as Record<string, string>) ?? {},
				setAt: (s['set-at'] as number) ?? 0.5,
				glow: (s.glow as string[]) ?? [],
				pulse: s.pulse ? point(s.pulse as PointSpec) : undefined,
				token: tok ? { text: tokenText, color: color(tok.color, 'hi', where), path: path(tok.path, where) } : undefined,
			};
		}),
	}));
	return { VW: size[0], VH: size[1], parts, stories };
}

/* ---------- the HTML layer ---------- */
const cssColor = (c: string) => `var(--fig-${c})`;
/** Titles of neutral boxes are in the text color, not in their gray outline color. */
const titleColor = (c: string) => cssColor(c === 'plain' || c === 'mute' ? 'ink' : c);

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** [text]{style} gets text styles, for example [yes,]{good} or [no]{bold bad}. */
const spans = (h: string) =>
	h.replace(/\[([^\]]+)\]\{([\w ]+)\}/g, (m, text, st) => {
		const tokens = st.trim().split(/\s+/);
		return tokens.every((k: string) => (STYLES as readonly string[]).includes(k)) ? `<span class="${tokens.map((k: string) => `dg-s-${k}`).join(' ')}">${text}</span>` : m;
	});
/** A label from the YAML as HTML: `code` becomes monospace, **text** bold, [text]{style} styled.
 *  Everything else is plain text. */
function rich(t: string): string {
	return spans(
		t
			.replace(/[&<>"]/g, (c) => ESC[c])
			.replace(/`([^`]+)`/g, '<code class="dg-mono">$1</code>')
			.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'),
	);
}
/** Text from the page is HTML already (Markdown did the code and bold); only the spans remain. */
const html = (p: Part, t: string) => (p.html ? spans(t) : rich(t));

const styleClasses = (s: string) => s.split(/\s+/).filter(Boolean).map((t) => `dg-s-${t}`).join(' ');

type Slot = { el: HTMLElement; badge?: HTMLElement; title?: HTMLElement; alpha: number; color: string; badgeText: string; badgeColor: string; titleText: string };

function el(tag: string, cls: string, html = ''): HTMLElement {
	const e = document.createElement(tag);
	e.className = cls;
	if (html) e.innerHTML = html;
	return e;
}

function place(e: HTMLElement, x: number, y: number, w?: number, h?: number) {
	e.style.left = `${x}px`;
	e.style.top = `${y}px`;
	if (w !== undefined) e.style.width = `${w}px`;
	if (h !== undefined) e.style.height = `${h}px`;
}

function buildLayer(box: HTMLElement, d: Diagram, onInput: (i: number) => void) {
	const layer = el('div', 'fig-layer not-content');
	layer.style.width = `${d.VW}px`;
	layer.style.height = `${d.VH}px`;
	const slots = d.parts.map((p): Slot | null => {
		let e: HTMLElement | null = null;
		let badge: HTMLElement | undefined;
		let title: HTMLElement | undefined;
		const [x, y, w, h] = p.at;
		if (p.kind === 'band' && p.text) {
			e = el('span', 'dg-band', html(p, p.text));
			place(e, x + 12, y - 9);
		} else if (p.kind === 'box') {
			e = el('div', `dg-box dg-${p.align}${p.icon ? ' dg-box--icon' : ''}${p.style === 'plain' ? ' dg-box--plain' : ''}`);
			place(e, x, y, w, h);
			// The title size, and the factor (against the default 13.5) for the text styles of its lines.
			if (p.size) e.style.setProperty('--s', `${p.size}px`), e.style.setProperty('--k', String(p.size / 13.5));
			if (p.pad !== undefined) e.style.setProperty(p.align === 'right' ? 'padding-right' : 'padding-left', `${p.pad}px`);
			if (p.text) e.append((title = p.titleStyle ? el('span', `dg-line ${styleClasses(p.titleStyle)}`, html(p, p.text)) : el('strong', 'dg-title', html(p, p.text))));
			if (p.sub) e.append(el('span', `dg-sub${p.mono ? ' dg-mono' : ''}`, html(p, p.sub)));
			for (const l of p.lines) e.append(el('span', `dg-line ${styleClasses(l.style)}`, html(p, l.text)));
			if (p.digit || p.look.badge || Object.values(p.states).some((s) => s.badge)) {
				badge = el('span', `dg-badge${p.digit ? ' dg-badge--digit' : ''}`);
				e.append(badge);
			}
			// A logic input is a switch: a button, also with Enter and Space.
			if (p.logic?.input) {
				e.classList.add('dg-input');
				e.setAttribute('role', 'button');
				e.tabIndex = 0;
				const i = d.parts.indexOf(p);
				const flip = (ev: Event) => {
					ev.preventDefault();
					ev.stopPropagation();
					onInput(i);
				};
				e.addEventListener('click', flip);
				e.addEventListener('keydown', (ev) => (ev.key === 'Enter' || ev.key === ' ') && flip(ev));
			}
		} else if ((p.kind === 'arrow' || p.kind === 'line') && p.text && p.labelAt) {
			e = el('div', `dg-label dg-label--${p.kind} dg-${p.align}`);
			e.append(el('strong', '', html(p, p.text)));
			if (p.sub) e.append(el('span', 'dg-sub dg-mono', html(p, p.sub)));
			place(e, ...p.labelAt);
		} else if (p.kind === 'dot' && p.text) {
			e = el('div', 'dg-dot', html(p, p.text));
			place(e, x - p.r, y - p.r, 2 * p.r, 2 * p.r);
			e.style.fontSize = `${p.r * 1.15}px`;
		} else if (p.kind === 'note' || p.kind === 'text') {
			e = el('div', `dg-${p.kind} dg-${p.align} ${styleClasses(p.style)}`, html(p, p.text));
			if (p.mono) e.classList.add('dg-mono');
			place(e, x, y, p.width);
			if (p.width) e.classList.add('dg-wrap');
		}
		if (!e) return null;
		layer.append(e);
		return { el: e, badge, title, alpha: -1, color: '', badgeText: '', badgeColor: '', titleText: '' };
	});
	const token = el('div', 'dg-token dg-mono');
	token.hidden = true;
	token.setAttribute('aria-hidden', 'true');
	layer.append(token);
	box.append(layer);

	let tokText = '', tokColor = '';
	return {
		update(i: number, alpha: number, look: Look) {
			const s = slots[i];
			if (!s) return;
			if (s.alpha !== alpha) s.el.style.opacity = String((s.alpha = alpha));
			if (s.color !== look.color) {
				s.el.style.setProperty('--c', cssColor((s.color = look.color)));
				s.el.style.setProperty('--t', titleColor(look.color));
			}
			if (s.badge) {
				if (s.badgeText !== look.badge) s.badge.textContent = s.badgeText = look.badge;
				if (s.badgeColor !== look.badgeColor) s.badge.style.setProperty('--b', cssColor((s.badgeColor = look.badgeColor)));
				s.badge.hidden = !look.badge;
			}
			if (s.title && s.titleText !== look.title) s.title.innerHTML = html(d.parts[i], (s.titleText = look.title) || d.parts[i].text);
		},
		pressed(i: number, on: boolean) {
			const s = slots[i];
			if (s && s.el.getAttribute('aria-pressed') !== String(on)) s.el.setAttribute('aria-pressed', String(on));
		},
		token(at: Pt | null, text = '', color = 'hi') {
			token.hidden = !at;
			if (!at) return;
			if (tokText !== text) token.textContent = tokText = text;
			if (tokColor !== color) token.style.setProperty('--c', cssColor((tokColor = color)));
			token.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -50%)`;
		},
	};
}

/* ---------- the canvas ---------- */
const ICONS: Record<string, typeof chipIcon> = { chip: chipIcon, ram: ramIcon, disk: diskIcon, nic: nicIcon };

function bandShape(x: CanvasRenderingContext2D, [a, b, w, h]: number[], c: string, fill: boolean) {
	rr(x, a, b, w, h, 12);
	const ga = x.globalAlpha;
	if (fill) {
		x.globalAlpha = ga * 0.05;
		x.fillStyle = c;
		x.fill();
		x.globalAlpha = ga;
	}
	x.setLineDash([6, 5]);
	x.lineWidth = 1.5;
	x.strokeStyle = c;
	x.stroke();
	x.setLineDash([]);
}

function cross(x: CanvasRenderingContext2D, [a, b, w, h]: number[], c: string) {
	x.strokeStyle = c;
	x.lineWidth = 2.5;
	x.beginPath();
	x.moveTo(a + 12, b + 8);
	x.lineTo(a + w - 12, b + h - 8);
	x.moveTo(a + w - 12, b + 8);
	x.lineTo(a + 12, b + h - 8);
	x.stroke();
}

function line(x: CanvasRenderingContext2D, pts: Pt[], c: string, lw: number, dash: number[]) {
	x.strokeStyle = c;
	x.lineWidth = lw;
	x.setLineDash(dash);
	x.beginPath();
	x.moveTo(...pts[0]);
	pts.slice(1).forEach((q) => x.lineTo(...q));
	x.stroke();
	x.setLineDash([]);
}

function shape(x: CanvasRenderingContext2D, pts: Pt[], c: string, fill: boolean, dash: boolean, under: string) {
	x.beginPath();
	x.moveTo(...pts[0]);
	pts.slice(1).forEach((q) => x.lineTo(...q));
	x.closePath();
	const ga = x.globalAlpha;
	if (fill) {
		x.fillStyle = under;
		x.fill();
		x.globalAlpha = ga * 0.16;
		x.fillStyle = c;
		x.fill();
		x.globalAlpha = ga;
	}
	x.setLineDash(dash ? [6, 5] : []);
	x.lineWidth = 1.8;
	x.strokeStyle = c;
	x.stroke();
	x.setLineDash([]);
}

/** The value of every logic part (0 for the others): the switches as the reader set them, the
 *  rest computed from them. */
function logicValues(parts: Part[], set: Map<string, 0 | 1>, fail: (m: string) => never = (m) => { throw new Error(m); }): (0 | 1)[] {
	const byId = new Map(parts.filter((p) => p.logic && p.id).map((p) => [p.id!, p]));
	const memo = new Map<string, 0 | 1>();
	const busy = new Set<string>();
	const ev = (e: Expr): 0 | 1 => {
		if (e.op === 'const') return e.v;
		if (e.op === 'id') return value(byId.get(e.id)!);
		if (e.op === '!') return ev(e.a) ? 0 : 1;
		const a = ev(e.a), b = ev(e.b);
		return (e.op === '&' ? a & b : e.op === '|' ? a | b : a ^ b) as 0 | 1;
	};
	const value = (p: Part): 0 | 1 => {
		const l = p.logic!;
		if (l.input) return set.get(p.id!) ?? l.start;
		if (!p.id) return ev(l.expr);
		if (memo.has(p.id)) return memo.get(p.id)!;
		if (busy.has(p.id)) fail(`logic: "${p.id}" depends on itself`);
		busy.add(p.id);
		const v = ev(l.expr);
		busy.delete(p.id);
		memo.set(p.id, v);
		return v;
	};
	return parts.map((p) => (p.logic ? value(p) : 0));
}

/** The look of every part at this moment of the story: its states set by earlier steps, and the
 *  on or off state of a logic part. */
function looks(d: Diagram, steps: DStep[], story: Story, logic?: (0 | 1)[]): Look[] {
	const state = new Map<string, string>();
	steps.forEach((s, k) => {
		if (k < story.i || (k === story.i && story.p >= s.setAt)) for (const [id, st] of Object.entries(s.set)) state.set(id, st);
	});
	return d.parts.map((p, i) => {
		const st = p.id ? state.get(p.id) : undefined;
		const look = st && p.states[st] ? { ...p.look, ...p.states[st] } : p.look;
		if (!p.logic || !logic) return look;
		const on = logic[i];
		return { ...look, ...(on ? (p.states.on ?? { color: 'good' }) : (p.states.off ?? {})), ...(p.digit ? { badge: String(on), badgeColor: on ? 'good' : 'mute' } : {}) };
	});
}

/** Draws the diagram file into the widget element: picture, labels, and its stories if any. */
export function mountDiagram(host: HTMLElement, tx: Texts, stageEl: HTMLElement, d: Diagram) {
	let layer!: ReturnType<typeof buildLayer>;
	// The switches the reader flipped; a flip draws the circuit again.
	const switched = new Map<string, 0 | 1>();
	const hasLogic = d.parts.some((p) => p.logic);
	const { scene } = storyFrame(host, tx, stageEl, {
		VW: d.VW,
		VH: d.VH,
		scenarios: d.stories,
		setup: (box) => {
			layer = buildLayer(box, d, (i) => {
				switched.set(d.parts[i].id!, logicValues(d.parts, switched)[i] ? 0 : 1);
				scene.render();
			});
		},
		paint(x: CanvasRenderingContext2D, P: Pal, story: Story, scenario: string) {
			const steps = (d.stories.find((s) => s.key === scenario)?.steps ?? []) as DStep[];
			const now = story.i >= 0 ? steps[story.i] : undefined;
			const values = hasLogic ? logicValues(d.parts, switched) : undefined;
			const L = looks(d, steps, story, values);
			const color = (c: string) => (P as unknown as Record<string, string>)[c] ?? P.ink;
			const glow = (id?: string) => (now && id && now.glow.includes(id) ? Math.sin(Math.PI * story.p) : 0);

			d.parts.forEach((p, i) => {
				const ids = [...(p.dim ? [p.id!] : []), ...p.with];
				const alpha = ids.length ? Math.min(...ids.map((id) => story.focus(id))) : 1;
				const look = L[i];
				const c = color(look.color);
				x.globalAlpha = alpha;
				if (p.kind === 'band') bandShape(x, p.at, c, p.fill);
				else if (p.kind === 'box') {
					const [a, b, w, h] = p.at;
					// Solid: a box covers what lies under it (parts are drawn in file order), as in the SVGs.
					node(x, a, b, w, h, c, { glow: glow(p.id), fa: !p.fill ? 0 : p.style === 'plain' ? 0.08 : 0.16, dash: p.dash, lw: p.weight, under: p.fill ? P.bg : undefined });
					ICONS[p.icon]?.(x, a + 28, b + h / 2, c);
					if (look.cross) cross(x, p.at, color('bad'));
				} else if (p.kind === 'arrow') {
					const lw = p.weight ?? (look.color === 'ink' ? 1.8 : 1.6);
					if (p.head === 'none' || p.head === 'start') line(x, p.path, c, lw, p.dash ? [5, 5] : []);
					else arrow(x, p.path, c, { dash: p.dash, lw });
					if (p.head === 'start' || p.head === 'both') arrow(x, [p.path[1], p.path[0]], c, { lw });
				} else if (p.kind === 'line') line(x, p.path, P.line, p.weight ?? 1.5, [3, 6]);
				else if (p.kind === 'dot') {
					x.beginPath();
					x.arc(p.at[0], p.at[1], p.r, 0, 7);
					if (p.fill) {
						x.fillStyle = c;
						x.fill();
					} else {
						x.strokeStyle = c;
						x.lineWidth = p.weight ?? 1.6;
						x.stroke();
					}
				} else if (p.kind === 'shape') shape(x, p.path, c, p.fill, p.dash, P.bg);
				layer.update(i, alpha, look);
				if (p.logic?.input) layer.pressed(i, !!values?.[i]);
			});

			// The moving part of the current step.
			x.globalAlpha = 1;
			if (now?.pulse) pulse(x, now.pulse, color(now.token?.color ?? 'hi'), (story.p - 0.4) * 2, 34);
			if (now?.token) layer.token(along(now.token.path, ease(story.p)), now.token.text, now.token.color);
			else layer.token(null);
		},
	});
	// The labels are the readable part; the canvas only has shapes.
	scene.canvas.removeAttribute('role');
	scene.canvas.removeAttribute('aria-label');
	scene.canvas.setAttribute('aria-hidden', 'true');
	scene.box.setAttribute('role', 'figure');
	scene.box.setAttribute('aria-label', tx.plain('title'));
}
