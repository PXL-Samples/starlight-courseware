// Starts every widget on the page. A widget is a file <name>.ts with a default export
// (el: HTMLElement) => void, here (diagram, deck, cast) or in the site's src/widgets/; the Markdown
// block :::<name> creates the element. A site's widget wins over one of the same name here.
type Widget = { default: (el: HTMLElement) => void };
const own = import.meta.glob<Widget>(['./*.ts', '!./_*.ts']);
const site = import.meta.glob<Widget>(['/src/widgets/*.ts', '!/src/widgets/_*.ts']);

const started: Promise<unknown>[] = [];
for (const el of document.querySelectorAll<HTMLElement>('.widget[data-widget]')) {
	const load = site[`/src/widgets/${el.dataset.widget}.ts`] ?? own[`./${el.dataset.widget}.ts`];
	if (!load) continue;
	started.push(
		load()
			.then((m) => m.default(el))
			.catch((err) => {
				el.classList.add('widget--error');
				console.error(`widget ${el.dataset.widget}:`, err);
			}),
	);
}

// A link to a section (page#heading) jumps before the figures have their final height: a canvas
// is sized a frame after its widget starts, a recording once its file is loaded. Keep the heading
// in place while the page settles: on every change of the page height, jump to it again. Stop when
// the reader scrolls, or 2 s after the page has loaded and every widget has started (widget code
// loads on its own, so the load event does not wait for it).
const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
if (target && started.length) {
	const pin = new ResizeObserver(() => target.scrollIntoView());
	const stop = () => pin.disconnect();
	pin.observe(document.body);
	for (const ev of ['wheel', 'touchmove', 'keydown', 'mousedown']) addEventListener(ev, stop, { once: true, passive: true });
	const loaded = new Promise((r) => (document.readyState === 'complete' ? r(null) : addEventListener('load', r, { once: true })));
	Promise.allSettled([loaded, ...started]).then(() => setTimeout(stop, 2000));
}
