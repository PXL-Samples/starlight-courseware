// Presents the slides of a page (::::slide blocks, see markdown/layout-directives.mjs) one at a
// time, full screen. The page itself shows the slides one under the other, so they can be read,
// searched and scrolled like any page. The :::deck block holds every text the viewer shows:
//
//   :::deck
//   - **present**: Present
//   - **from**: Present from slide {n}
//   - **previous**: Previous slide
//   - **next**: Next slide
//   - **close**: Close
//   - **counter**: {n} / {total}
//   - **exam**: Exam material
//   :::
//
// Keys while presenting: right, down, page down and space go forward; left, up, page up and
// backspace go back; home and end jump to the first and last slide; escape closes.
import { texts, stage, button } from './_kit';

export default function deck(el: HTMLElement) {
	const tx = texts(el);
	const slides = [...document.querySelectorAll<HTMLElement>('.slide')];
	if (!slides.length) throw new Error('deck: the page has no ::::slide blocks');
	const root = document.documentElement;
	let current = 0;
	let on = false;

	// Pictures: every picture's ratio (width / height) goes in --r, for its size in slides.css. A
	// slide whose pictures have no columns set (cols="..." on the slide) gets the arrangement in
	// which they come out largest: one row, two rows, ... up to one picture a row. In a row the
	// pictures share the width by their ratio, so they come out the same height. A slide with text
	// next to its pictures (split) and no text width set (text="...") also gets the text width,
	// from 55% down to 35% of the slide, at which its pictures come out largest and the text still
	// fits.
	const ratio = (img: HTMLImageElement | null) => {
		const w = Number(img?.getAttribute('width')), h = Number(img?.getAttribute('height'));
		return w > 0 && h > 0 ? w / h : 1.5;
	};
	for (const img of document.querySelectorAll<HTMLImageElement>('.slide-fig img')) {
		img.style.setProperty('--r', ratio(img).toFixed(4));
	}
	for (const m of document.querySelectorAll<HTMLElement>('.slide-media:not(.slide-media--grid)')) {
		const figs = [...m.children] as HTMLElement[];
		if (!figs.length || !figs.every((f) => f.classList.contains('slide-fig'))) continue;
		const sl = m.closest('.slide') as HTMLElement;
		const text = sl.querySelector<HTMLElement>('.slide-text');
		let plan = layout(m, figs);
		if (text && sl.classList.contains('slide--split') && !sl.style.getPropertyValue('--slide-text')) {
			let pick = 55;
			for (const t of [50, 45, 40, 35]) {
				sl.style.setProperty('--slide-text', `${t}%`);
				if (text.scrollHeight > text.clientHeight + 1) break;
				const p = layout(m, figs);
				if (p.area > plan.area + figs.length * Math.log(1.06)) [plan, pick] = [p, t];
			}
			sl.style.setProperty('--slide-text', `${pick}%`);
		}
		if (figs.length > 1) apply(m, figs, plan.rows);
	}

	function layout(m: HTMLElement, figs: HTMLElement[]) {
		const unit = (m.closest('.slide') as HTMLElement).clientWidth / 100; // 1cqi
		const gap = 2 * unit;
		const fs = parseFloat(getComputedStyle(figs[0]).fontSize);
		const cap = (f: HTMLElement) => (f.querySelector('figcaption') ? fs * 0.68 * 1.3 * 2 + 0.6 * unit : 0);
		const W = m.clientWidth, H = m.clientHeight;
		const r = figs.map((f) => ratio(f.querySelector('img')));
		let best = { area: -Infinity, rows: [] as number[][] };
		for (let k = 1; k <= figs.length; k++) {
			// k rows, the pictures in their order, as even as can be.
			const rows: number[][] = [];
			let i = 0;
			for (let j = 0; j < k; j++) {
				const n = Math.ceil((figs.length - i) / (k - j));
				rows.push([...Array(n).keys()].map((x) => x + i));
				i += n;
			}
			// Each row at the full width; then all rows scaled down if they are too tall together.
			const hs = rows.map((row) => (W - gap * (row.length - 1)) / row.reduce((a, x) => a + r[x], 0));
			const caps = rows.map((row) => Math.max(...row.map((x) => cap(figs[x]))));
			const room = H - gap * (k - 1) - caps.reduce((a, b) => a + b, 0);
			const sc = Math.min(1, room / hs.reduce((a, b) => a + b, 0));
			// The score adds the logarithm of each picture's area: a large total with one tiny
			// picture loses to pictures of more even size.
			const area = rows.reduce((a, row, j) => a + row.reduce((b, x) => b + Math.log((hs[j] * sc) ** 2 * r[x]), 0), 0);
			if (area > best.area) best = { area, rows };
		}
		return best;
	}

	function apply(m: HTMLElement, figs: HTMLElement[], rows: number[][]) {
		const r = figs.map((f) => ratio(f.querySelector('img')));
		const capped = (row: number[]) => row.some((x) => figs[x].querySelector('figcaption'));
		m.classList.add('slide-media--rows');
		for (const row of rows) {
			const div = document.createElement('div');
			div.className = 'slide-row';
			// Rows share the height by their height at the full width (a caption adds a little).
			const h = 1 / row.reduce((a, x) => a + r[x], 0);
			// (Grow values below 1 in total would leave room unused: these are in hundredths.)
			div.style.flexGrow = (100 * h * (capped(row) ? 1.15 : 1)).toFixed(1);
			for (const x of row) {
				figs[x].style.flexGrow = (100 * r[x]).toFixed(1);
				div.append(figs[x]);
			}
			m.append(div);
		}
	}

	const s = stage(el);
	button(s, tx.plain('present'), () => start(0), { kind: 'primary' });

	slides.forEach((sl, i) => {
		const n = document.createElement('button');
		n.type = 'button';
		n.className = 'slide-num';
		n.textContent = String(i + 1);
		n.setAttribute('aria-label', tx.plain('from', { n: i + 1 }));
		n.title = n.getAttribute('aria-label')!;
		n.addEventListener('click', () => start(i));
		sl.appendChild(n);
		if (sl.hasAttribute('data-exam')) {
			const b = document.createElement('span');
			b.className = 'slide-exam';
			b.innerHTML = tx.html('exam');
			sl.appendChild(b);
		}
	});

	// The screen of the presentation: a layer on top of the page. The current slide moves into it
	// and back to its place (a marker) afterwards; Starlight's columns would keep a slide that stays
	// in place under the page's other parts. The screen has the content class, so the slide keeps
	// its styles there.
	const screen = document.createElement('div');
	screen.className = 'deck-screen sl-markdown-content';
	const mark = document.createComment('slide');
	const bar = document.createElement('div');
	bar.className = 'deck-bar';
	const mk = (key: string, f: () => void, cls: string) => {
		const b = document.createElement('button');
		b.type = 'button';
		b.className = `deck-btn ${cls}`;
		b.setAttribute('aria-label', tx.plain(key));
		b.title = tx.plain(key);
		b.addEventListener('click', f);
		return b;
	};
	const prev = mk('previous', () => go(current - 1), 'deck-btn--prev');
	const next = mk('next', () => go(current + 1), 'deck-btn--next');
	const count = document.createElement('span');
	count.className = 'deck-count';
	count.setAttribute('aria-live', 'polite');
	const close = mk('close', () => stop(), 'deck-btn--close');
	bar.append(prev, count, next, close);
	screen.append(bar);
	document.body.append(screen);

	function go(i: number) {
		const to = Math.max(0, Math.min(slides.length - 1, i));
		putBack();
		current = to;
		slides[current].classList.add('is-current');
		slides[current].replaceWith(mark);
		screen.prepend(slides[current]);
		count.textContent = tx.plain('counter', { n: current + 1, total: slides.length });
		prev.disabled = current === 0;
		next.disabled = current === slides.length - 1;
	}

	function start(i: number) {
		on = true;
		screen.classList.add('is-idle');
		root.classList.add('deck-on');
		go(i);
		root.requestFullscreen?.().catch(() => {});
		next.focus({ preventScroll: true });
	}

	function stop() {
		if (!on) return;
		on = false;
		root.classList.remove('deck-on');
		putBack();
		if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
		slides[current].scrollIntoView({ block: 'center' });
	}

	function putBack() {
		if (!mark.parentNode) return;
		slides[current].classList.remove('is-current');
		mark.replaceWith(slides[current]);
	}

	// The bar and the pointer go away while the mouse rests.
	let idle = 0;
	screen.addEventListener('pointermove', () => {
		screen.classList.remove('is-idle');
		clearTimeout(idle);
		idle = window.setTimeout(() => screen.classList.add('is-idle'), 2000);
	});

	document.addEventListener('fullscreenchange', () => {
		if (!document.fullscreenElement) stop();
	});

	document.addEventListener('keydown', (e) => {
		if (!on || e.altKey || e.ctrlKey || e.metaKey) return;
		// Keys typed into a field or used by a focused control inside a slide stay theirs.
		const t = e.target as HTMLElement;
		if (t.closest('input, textarea, select, [contenteditable]')) return;
		const fwd = ['ArrowRight', 'ArrowDown', 'PageDown', ' '];
		const back = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'];
		if (e.key === ' ' && t.closest('button, a') && !t.closest('.deck-bar')) return;
		if (fwd.includes(e.key)) go(current + 1);
		else if (back.includes(e.key)) go(current - 1);
		else if (e.key === 'Home') go(0);
		else if (e.key === 'End') go(slides.length - 1);
		else if (e.key === 'Escape') stop();
		else return;
		e.preventDefault();
	});
}
