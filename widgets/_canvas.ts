// Canvas scenes and step-by-step stories.
// A scene is drawn in a virtual box (VW x VH) and scaled to the page width. Colors come from
// CSS variables (--fig-*), so they follow Starlight's dark and light theme.
// At rest a scene shows the whole diagram; a story dims what is not involved and moves tokens.
import type { Texts } from './_kit';

export type Pal = {
	ink: string; mute: string; line: string; bg: string; panel: string;
	user: string; kernel: string; hw: string; net: string; hi: string; bad: string; good: string; cfg: string; plain: string;
	font: string;
};
export const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace';
const KEYS = ['ink', 'mute', 'line', 'bg', 'panel', 'user', 'kernel', 'hw', 'net', 'hi', 'bad', 'good', 'cfg', 'plain'] as const;

export function palette(el: Element): Pal {
	const cs = getComputedStyle(el);
	const p = Object.fromEntries(KEYS.map((k) => [k, cs.getPropertyValue(`--fig-${k}`).trim() || '#888'])) as Record<(typeof KEYS)[number], string>;
	return { ...p, font: cs.fontFamily };
}

/* ---------- math ---------- */
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** The part of p (0 to 1) that falls between a and b, as 0 to 1. */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
export type Pt = [number, number];

/** The point at fraction t of the length of a polyline. */
export function along(pts: Pt[], t: number): Pt {
	const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
	let d = clamp(t) * lens.reduce((a, b) => a + b, 0);
	for (let i = 0; i < lens.length; i++) {
		if (d <= lens[i] || i === lens.length - 1) {
			const f = lens[i] ? clamp(d / lens[i]) : 1;
			return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)];
		}
		d -= lens[i];
	}
	return pts[pts.length - 1];
}

/* ---------- the canvas ---------- */
export class Scene {
	readonly canvas: HTMLCanvasElement;
	x: CanvasRenderingContext2D;
	P: Pal;
	private scale = 1;

	constructor(readonly box: HTMLElement, readonly VW: number, readonly VH: number, label: string, private paint: (x: CanvasRenderingContext2D, P: Pal) => void) {
		this.canvas = document.createElement('canvas');
		this.canvas.setAttribute('role', 'img');
		this.canvas.setAttribute('aria-label', label);
		box.appendChild(this.canvas);
		// The width to height ratio, for CSS that fits the figure in a height (a slide).
		box.style.setProperty('--fig-ratio', String(VW / VH));
		this.x = this.canvas.getContext('2d')!;
		this.P = palette(box);
		new ResizeObserver(() => this.render()).observe(box);
		new MutationObserver(() => {
			this.P = palette(box);
			this.render();
		}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
	}

	render() {
		const w = this.box.clientWidth || this.VW;
		let s = Math.min(1.3, w / this.VW), oy = 0;
		// Enlarged (storyFrame's zoom dialog) or on a slide: fit the height of the box as well, and center.
		if (this.box.closest('dialog[open], .slide')) {
			const H = this.box.clientHeight || this.VH;
			s = Math.min(w / this.VW, H / this.VH);
			oy = Math.max(0, (H - this.VH * s) / 2);
		}
		const d = devicePixelRatio || 1, h = Math.ceil(this.VH * s);
		this.canvas.style.top = `${oy}px`;
		if (this.canvas.width !== Math.round(w * d) || this.canvas.height !== Math.round(h * d)) {
			this.canvas.width = Math.round(w * d);
			this.canvas.height = Math.round(h * d);
			this.canvas.style.height = `${h}px`;
		}
		this.scale = s;
		// An HTML layer on top of the canvas (the labels of a diagram) follows the same scale.
		const layer = this.box.querySelector<HTMLElement>(':scope > .fig-layer');
		const tf = `translate(${(w - this.VW * s) / 2}px, ${oy}px) scale(${s})`;
		if (layer && layer.style.transform !== tf) layer.style.transform = tf;
		const x = this.x;
		x.setTransform(1, 0, 0, 1, 0, 0);
		x.clearRect(0, 0, this.canvas.width, this.canvas.height);
		x.setTransform(d * s, 0, 0, d * s, (d * (w - this.VW * s)) / 2, 0);
		x.globalAlpha = 1;
		this.paint(x, this.P);
	}
}

/* ---------- drawing ---------- */
type TextOpts = { s?: number; w?: number; c?: string; al?: CanvasTextAlign; mono?: boolean; base?: CanvasTextBaseline };

export function rr(x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r = 8) {
	x.beginPath();
	x.roundRect(a, b, w, h, r);
}

export function txt(x: CanvasRenderingContext2D, P: Pal, t: string, a: number, b: number, o: TextOpts = {}) {
	x.font = `${o.w ?? 400} ${o.s ?? 14}px ${o.mono ? MONO : P.font}`;
	x.fillStyle = o.c ?? P.ink;
	x.textAlign = o.al ?? 'center';
	x.textBaseline = o.base ?? 'alphabetic';
	x.fillText(t, a, b);
	x.textAlign = 'left';
	x.textBaseline = 'alphabetic';
}

/** Text broken into lines that fit maxW; returns the number of lines. */
export function wrap(x: CanvasRenderingContext2D, P: Pal, t: string, a: number, b: number, maxW: number, o: TextOpts & { lh?: number } = {}) {
	x.font = `${o.w ?? 400} ${o.s ?? 14}px ${o.mono ? MONO : P.font}`;
	const lines: string[] = [];
	let line = '';
	for (const word of t.split(' ')) {
		const test = line ? `${line} ${word}` : word;
		if (x.measureText(test).width > maxW && line) {
			lines.push(line);
			line = word;
		} else line = test;
	}
	if (line) lines.push(line);
	const lh = o.lh ?? (o.s ?? 14) * 1.3;
	lines.forEach((l, i) => txt(x, P, l, a, b + i * lh, o));
	return lines.length;
}

/** A box with an outline in color c and a light fill of the same color. glow lights it up.
 *  under: a color painted first, so the box covers what was drawn before it. */
export function node(x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, c: string, o: { fa?: number; dash?: boolean; lw?: number; r?: number; glow?: number; under?: string } = {}) {
	const ga = x.globalAlpha;
	rr(x, a, b, w, h, o.r ?? 8);
	if (o.under) {
		x.fillStyle = o.under;
		x.fill();
	}
	x.globalAlpha = ga * (o.fa ?? 0.16) + ga * (o.glow ?? 0) * 0.2;
	x.fillStyle = c;
	x.fill();
	x.globalAlpha = ga;
	if (o.glow) {
		x.shadowColor = c;
		x.shadowBlur = 18 * o.glow;
	}
	x.setLineDash(o.dash ? [6, 5] : []);
	x.lineWidth = (o.lw ?? 1.8) + (o.glow ?? 0) * 1.2;
	x.strokeStyle = c;
	x.stroke();
	x.setLineDash([]);
	x.shadowBlur = 0;
}

/** A node with a bold title in its color and an optional second line. */
export function block(x: CanvasRenderingContext2D, P: Pal, a: number, b: number, w: number, h: number, c: string, title: string, sub = '', o: { glow?: number; mono?: boolean; dash?: boolean; s?: number } = {}) {
	node(x, a, b, w, h, c, { glow: o.glow, dash: o.dash });
	const s = o.s ?? 15;
	if (sub) {
		txt(x, P, title, a + w / 2, b + h / 2 - 3, { s, w: 700, c });
		txt(x, P, sub, a + w / 2, b + h / 2 + s, { s: s - 2.5, c: P.mute, mono: o.mono });
	} else txt(x, P, title, a + w / 2, b + h / 2 + s * 0.35, { s, w: 700, c });
}

/** A dashed frame around a group, with its title cut into the top edge. */
export function band(x: CanvasRenderingContext2D, P: Pal, a: number, b: number, w: number, h: number, c: string, title: string) {
	rr(x, a, b, w, h, 12);
	x.globalAlpha *= 1;
	const ga = x.globalAlpha;
	x.globalAlpha = ga * 0.05;
	x.fillStyle = c;
	x.fill();
	x.globalAlpha = ga;
	x.setLineDash([6, 5]);
	x.lineWidth = 1.5;
	x.strokeStyle = c;
	x.stroke();
	x.setLineDash([]);
	x.font = `700 13px ${P.font}`;
	const tw = x.measureText(title).width;
	x.fillStyle = P.bg;
	x.fillRect(a + 12, b - 9, tw + 10, 18);
	txt(x, P, title, a + 17, b + 4.5, { s: 13, w: 700, c, al: 'left' });
}

/** A line through pts with an arrow head at the end. */
export function arrow(x: CanvasRenderingContext2D, pts: Pt[], c: string, o: { lw?: number; dash?: boolean; head?: boolean } = {}) {
	x.strokeStyle = c;
	x.lineWidth = o.lw ?? 1.6;
	x.setLineDash(o.dash ? [5, 5] : []);
	x.beginPath();
	x.moveTo(...pts[0]);
	pts.slice(1).forEach((p) => x.lineTo(...p));
	x.stroke();
	x.setLineDash([]);
	if (o.head === false) return;
	const [ax, ay] = pts[pts.length - 2], [bx, by] = pts[pts.length - 1];
	const L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
	x.fillStyle = c;
	x.beginPath();
	x.moveTo(bx, by);
	x.lineTo(bx - ux * 9 - uy * 4.5, by - uy * 9 + ux * 4.5);
	x.lineTo(bx - ux * 9 + uy * 4.5, by - uy * 9 - ux * 4.5);
	x.fill();
}

/** Dots moving along a polyline, phase t (0 to 1), for a flow that is going on. */
export function flow(x: CanvasRenderingContext2D, pts: Pt[], c: string, t: number, k = 3, r = 3) {
	x.fillStyle = c;
	for (let i = 0; i < k; i++) {
		const [px, py] = along(pts, (t + i / k) % 1);
		x.beginPath();
		x.arc(px, py, r, 0, 7);
		x.fill();
	}
}

/** A token: a glowing pill with a label, or a glowing dot without one. */
export function token(x: CanvasRenderingContext2D, P: Pal, [a, b]: Pt, c: string, label = '', o: { mono?: boolean; s?: number; alpha?: number } = {}) {
	const ga = x.globalAlpha;
	x.globalAlpha = ga * (o.alpha ?? 1);
	x.shadowColor = c;
	x.shadowBlur = 16;
	if (!label) {
		x.fillStyle = c;
		x.beginPath();
		x.arc(a, b, 7, 0, 7);
		x.fill();
		x.shadowBlur = 0;
		x.globalAlpha = ga;
		return;
	}
	const s = o.s ?? 13;
	x.font = `700 ${s}px ${o.mono ?? true ? MONO : P.font}`;
	const w = x.measureText(label).width + 18, h = s + 12;
	rr(x, a - w / 2, b - h / 2, w, h, h / 2);
	x.fillStyle = P.bg;
	x.fill();
	x.lineWidth = 2;
	x.strokeStyle = c;
	x.stroke();
	x.shadowBlur = 0;
	txt(x, P, label, a, b + s * 0.36, { s, w: 700, c, mono: o.mono ?? true });
	x.globalAlpha = ga;
}

/** A ring that grows and fades, for "something happens here". p from 0 to 1. */
export function pulse(x: CanvasRenderingContext2D, [a, b]: Pt, c: string, p: number, r = 30) {
	if (p <= 0 || p >= 1) return;
	const ga = x.globalAlpha;
	x.globalAlpha = ga * (1 - p);
	x.strokeStyle = c;
	x.lineWidth = 3;
	x.beginPath();
	x.arc(a, b, 6 + r * p, 0, 7);
	x.stroke();
	x.globalAlpha = ga;
}

/** A small label with a colored background, for a mode or a state. */
export function badge(x: CanvasRenderingContext2D, P: Pal, a: number, b: number, t: string, c: string, o: { s?: number; al?: 'left' | 'center' } = {}) {
	const s = o.s ?? 12;
	x.font = `700 ${s}px ${P.font}`;
	const w = x.measureText(t).width + 14, h = s + 10;
	const left = o.al === 'left' ? a : a - w / 2;
	rr(x, left, b - h / 2, w, h, 5);
	x.fillStyle = c;
	x.fill();
	txt(x, P, t, left + w / 2, b + s * 0.36, { s, w: 700, c: P.bg });
	return w;
}

/* ---------- icons, drawn in color c around a center ---------- */
export function chipIcon(x: CanvasRenderingContext2D, cx: number, cy: number, c: string, sz = 22) {
	x.strokeStyle = c;
	x.lineWidth = 1.6;
	rr(x, cx - sz / 2, cy - sz / 2, sz, sz, 3);
	x.stroke();
	rr(x, cx - sz / 4, cy - sz / 4, sz / 2, sz / 2, 2);
	x.stroke();
	for (let i = -1; i <= 1; i++) {
		const o = (i * sz) / 4;
		[[cx + o, cy - sz / 2, cx + o, cy - sz / 2 - 4], [cx + o, cy + sz / 2, cx + o, cy + sz / 2 + 4], [cx - sz / 2, cy + o, cx - sz / 2 - 4, cy + o], [cx + sz / 2, cy + o, cx + sz / 2 + 4, cy + o]].forEach(([a, b, d, e]) => {
			x.beginPath();
			x.moveTo(a, b);
			x.lineTo(d, e);
			x.stroke();
		});
	}
}

export function diskIcon(x: CanvasRenderingContext2D, cx: number, cy: number, c: string, sz = 22) {
	const w = sz, h = sz * 0.9, ry = 4;
	x.strokeStyle = c;
	x.lineWidth = 1.6;
	x.beginPath();
	x.ellipse(cx, cy - h / 2 + ry, w / 2, ry, 0, 0, 7);
	x.stroke();
	x.beginPath();
	x.moveTo(cx - w / 2, cy - h / 2 + ry);
	x.lineTo(cx - w / 2, cy + h / 2 - ry);
	x.ellipse(cx, cy + h / 2 - ry, w / 2, ry, 0, Math.PI, 0, true);
	x.lineTo(cx + w / 2, cy - h / 2 + ry);
	x.stroke();
}

export function ramIcon(x: CanvasRenderingContext2D, cx: number, cy: number, c: string, sz = 24) {
	x.strokeStyle = c;
	x.lineWidth = 1.6;
	rr(x, cx - sz / 2, cy - sz / 4, sz, sz / 2, 2);
	x.stroke();
	for (let i = 0; i < 4; i++) {
		x.strokeRect(cx - sz / 2 + 3 + i * (sz / 4), cy - sz / 8, sz / 8, sz / 4);
	}
}

export function nicIcon(x: CanvasRenderingContext2D, cx: number, cy: number, c: string, sz = 22) {
	x.strokeStyle = c;
	x.lineWidth = 1.6;
	rr(x, cx - sz / 2, cy - sz / 3, sz, (sz * 2) / 3, 2);
	x.stroke();
	x.strokeRect(cx - sz / 6, cy - sz / 6, sz / 3, sz / 3);
	x.beginPath();
	x.moveTo(cx - sz / 2 + 3, cy + sz / 3);
	x.lineTo(cx - sz / 2 + 3, cy + sz / 3 + 4);
	x.moveTo(cx + sz / 2 - 3, cy + sz / 3);
	x.lineTo(cx + sz / 2 - 3, cy + sz / 3 + 4);
	x.stroke();
}

/* ---------- the story engine ---------- */
export type Step = { cap: string; dur?: number; focus?: string[] };
const DIM = 0.22;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Plays a list of steps. While a step runs, p goes from 0 to 1 in dur seconds.
 * i = -1 is the rest state: the whole diagram, nothing dimmed.
 * Play runs all steps; Next and Back run one step and stop.
 */
export class Story {
	steps: Step[] = [];
	i = -1;
	p = 0;
	private mode: 'stop' | 'all' | 'one' = 'stop';
	private hold = 0;
	private raf = 0;
	private last = 0;
	/** Seconds since the widget started, for flows that keep moving. */
	clock = 0;
	onChange: () => void = () => {};

	constructor(private redraw: () => void, private ambient = false) {
		if (ambient) this.loop();
	}

	load(steps: Step[]) {
		this.steps = steps;
		this.rest();
	}

	rest() {
		this.mode = 'stop';
		this.i = -1;
		this.p = 0;
		this.onChange();
		this.redraw();
	}

	get playing() {
		return this.mode === 'all';
	}

	play() {
		if (!this.steps.length) return;
		if (this.i < 0 || (this.i === this.steps.length - 1 && this.p >= 1)) this.go(0);
		this.mode = 'all';
		this.onChange();
		this.loop();
	}

	pause() {
		this.mode = 'stop';
		this.onChange();
	}

	next() {
		if (this.i < this.steps.length - 1) this.go(this.i + 1);
		this.mode = 'one';
		this.onChange();
		this.loop();
	}

	back() {
		this.go(Math.max(0, this.i - 1));
		this.mode = 'one';
		this.onChange();
		this.loop();
	}

	private go(i: number) {
		this.i = i;
		this.p = 0;
		this.hold = 0;
	}

	/** 1 for a part in focus in this step, DIM for the others; blends at the start of a step. */
	focus(id: string): number {
		if (this.i < 0) return 1;
		const f = (s?: Step) => (!s?.focus ? 1 : s.focus.includes(id) ? 1 : DIM);
		const cur = f(this.steps[this.i]);
		const prev = this.i > 0 ? f(this.steps[this.i - 1]) : 1;
		return lerp(prev, cur, ease(clamp(this.p * 4)));
	}

	/** Has the story reached step k (finished it, or is it running now)? */
	reached(k: number) {
		return this.i > k || (this.i === k && this.p > 0);
	}

	/** Progress of step k: 0 before it, 1 after it, p while it runs. */
	at(k: number) {
		return this.i > k ? 1 : this.i < k ? 0 : this.p;
	}

	private loop() {
		if (this.raf) return;
		this.last = performance.now();
		const tick = (now: number) => {
			const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
			this.last = now;
			this.clock += dt;
			let busy = this.ambient;
			if (this.mode !== 'stop' && this.i >= 0) {
				const s = this.steps[this.i];
				if (this.p < 1) {
					this.p = reduced() ? 1 : Math.min(1, this.p + dt / (s.dur ?? 2.4));
					busy = true;
				} else if (this.mode === 'all' && this.i < this.steps.length - 1) {
					this.hold += dt;
					busy = true;
					if (this.hold > 0.9) {
						this.go(this.i + 1);
						this.onChange();
					}
				} else {
					this.mode = 'stop';
					this.onChange();
				}
			}
			this.redraw();
			this.raf = busy ? requestAnimationFrame(tick) : 0;
		};
		this.raf = requestAnimationFrame(tick);
	}
}

/* ---------- the controls around a scene ---------- */
export type Scenario = { key: string; steps: Step[] };

/**
 * Builds: scenario buttons, the canvas, the caption, and Back / Play / Next.
 * Captions and button texts come from the widget's texts; ui.* keys are optional.
 */
export function storyFrame(el: HTMLElement, tx: Texts, stage: HTMLElement, o: { VW: number; VH: number; scenarios: Scenario[]; paint: (x: CanvasRenderingContext2D, P: Pal, st: Story, scenario: string) => void; ambient?: boolean; setup?: (box: HTMLElement) => void }) {
	const has = (k: string) => !!el.querySelector(`.widget-texts > li[data-key="${k}"]`);
	const ui = (k: string, d: string) => (has(k) ? tx.plain(k) : d);

	const chips = document.createElement('div');
	chips.className = 'fig-chips';
	stage.appendChild(chips);
	const box = document.createElement('div');
	box.className = 'fig-canvas';
	stage.appendChild(box);
	const cap = document.createElement('p');
	cap.className = 'fig-cap';
	cap.setAttribute('aria-live', 'polite');
	stage.appendChild(cap);
	const bar = document.createElement('div');
	bar.className = 'fig-bar';
	stage.appendChild(bar);

	o.setup?.(box);
	let scenario = o.scenarios[0]?.key ?? '';
	const scene = new Scene(box, o.VW, o.VH, tx.plain('title'), (x, P) => o.paint(x, P, story, scenario));
	const story = new Story(() => scene.render(), o.ambient);

	const mk = (label: string, cls: string, f: () => void) => {
		const b = document.createElement('button');
		b.type = 'button';
		b.className = cls;
		b.textContent = label;
		b.addEventListener('click', f);
		return b;
	};
	const btnBack = mk(ui('ui.back', 'Back'), 'fig-btn', () => story.back());
	const btnPlay = mk(ui('ui.play', 'Play'), 'fig-btn fig-btn--main', () => (story.playing ? story.pause() : story.play()));
	const btnNext = mk(ui('ui.next', 'Next'), 'fig-btn', () => story.next());
	const btnRest = mk(ui('ui.rest', 'Whole picture'), 'fig-btn fig-btn--quiet', () => story.rest());
	const count = document.createElement('span');
	count.className = 'fig-count';
	bar.append(btnBack, btnPlay, btnNext, count, btnRest);

	// Zoom: the button in the corner, or a click on the picture, opens the figure in a dialog that
	// fills the window, with its controls. Escape, the button or a click beside it closes it.
	let dlg: HTMLDialogElement | undefined;
	const mark = document.createComment('figure');
	const zoomLabel = ui('ui.zoom', 'Enlarge'), unzoomLabel = ui('ui.unzoom', 'Close');
	const zoom = mk('', 'fig-zoom-btn', () => toggleZoom());
	zoom.setAttribute('aria-label', zoomLabel);
	zoom.title = zoomLabel;
	box.appendChild(zoom);
	box.addEventListener('click', (e) => {
		if (!dlg?.open && !zoom.contains(e.target as Node)) toggleZoom();
	});
	function toggleZoom() {
		if (dlg?.open) return dlg.close();
		if (!dlg) {
			dlg = document.createElement('dialog');
			dlg.className = 'fig-zoom';
			dlg.setAttribute('aria-label', tx.plain('title'));
			dlg.addEventListener('click', (e) => e.target === dlg && dlg.close());
			dlg.addEventListener('close', () => {
				mark.replaceWith(stage);
				zoom.setAttribute('aria-label', zoomLabel);
				zoom.title = zoomLabel;
				zoom.focus();
			});
			el.appendChild(dlg);
		}
		stage.replaceWith(mark);
		dlg.append(stage);
		dlg.showModal();
		zoom.setAttribute('aria-label', unzoomLabel);
		zoom.title = unzoomLabel;
		zoom.focus();
	}

	const chipButtons = o.scenarios.map((s) => {
		const b = mk(tx.plain(`scenario.${s.key}`), 'fig-chip', () => {
			scenario = s.key;
			chipButtons.forEach((c, i) => c.setAttribute('aria-pressed', String(o.scenarios[i].key === s.key)));
			story.load(s.steps);
			story.play();
		});
		chips.appendChild(b);
		return b;
	});
	if (o.scenarios.length < 2) chips.hidden = true;
	// A figure without stories is a picture: no controls, and a caption only if there is a rest text.
	if (!o.scenarios.length) {
		bar.hidden = true;
		cap.hidden = !has('rest');
	}

	story.onChange = () => {
		const n = story.steps.length;
		cap.innerHTML = story.i < 0 ? (has('rest') ? tx.html('rest') : '') : tx.html(story.steps[story.i].cap);
		count.textContent = story.i < 0 ? '' : `${story.i + 1} / ${n}`;
		btnPlay.textContent = story.playing ? ui('ui.pause', 'Pause') : ui('ui.play', 'Play');
		btnBack.disabled = story.i <= 0;
		btnNext.disabled = story.i >= n - 1;
		btnRest.disabled = story.i < 0;
	};
	if (o.scenarios.length) {
		chipButtons[0]?.setAttribute('aria-pressed', 'true');
		story.load(o.scenarios[0].steps);
	} else story.onChange();
	return { story, scene, cap, bar, chips, setScenario: (k: string) => (scenario = k) };
}
