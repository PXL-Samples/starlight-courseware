// The popup of glossary links (markdown/glossary.mjs): the definition shows on hover and on
// keyboard focus; a click still goes to the glossary page.
const links = document.querySelectorAll<HTMLAnchorElement>('.sl-markdown-content a.gloss');
if (links.length) {
	const tip = document.createElement('div');
	tip.className = 'gloss-tip';
	tip.id = 'gloss-tip';
	tip.setAttribute('role', 'tooltip');
	tip.hidden = true;
	document.body.append(tip);
	let hideTimer = 0;

	const show = (a: HTMLAnchorElement) => {
		clearTimeout(hideTimer);
		tip.replaceChildren();
		const term = document.createElement('strong');
		term.textContent = a.dataset.term ?? '';
		tip.append(term, document.createTextNode(` ${a.dataset.def ?? ''}`));
		tip.hidden = false;
		a.setAttribute('aria-describedby', tip.id);
		// Below the link, or above it when there is no room; kept inside the window.
		const r = a.getBoundingClientRect();
		const w = Math.min(320, window.innerWidth - 16);
		tip.style.width = `${w}px`;
		const left = Math.max(8, Math.min(r.left + window.scrollX, window.scrollX + window.innerWidth - w - 8));
		tip.style.left = `${left}px`;
		const below = r.bottom + 8;
		const h = tip.offsetHeight;
		tip.style.top = `${(below + h > window.innerHeight ? r.top - h - 8 : below) + window.scrollY}px`;
	};
	const hide = (a: HTMLAnchorElement) => {
		hideTimer = window.setTimeout(() => {
			tip.hidden = true;
			a.removeAttribute('aria-describedby');
		}, 120);
	};
	for (const a of links) {
		a.addEventListener('mouseenter', () => show(a));
		a.addEventListener('focus', () => show(a));
		a.addEventListener('mouseleave', () => hide(a));
		a.addEventListener('blur', () => hide(a));
	}
	document.addEventListener('keydown', (e) => {
		if (e.key === 'Escape') tip.hidden = true;
	});
}
