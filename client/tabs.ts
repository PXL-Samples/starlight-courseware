// Tabs from ::::tabs blocks (markdown/layout-directives.mjs). Picking a label picks it in every
// tab group on the page that has it, and the choice is kept for the next pages.
const KEY = 'course-tab';

function select(group: HTMLElement, label: string) {
	const panels = [...group.querySelectorAll<HTMLElement>(':scope > .tab-panel')];
	if (!panels.some((p) => p.dataset.label === label)) return;
	for (const p of panels) p.hidden = p.dataset.label !== label;
	for (const b of group.querySelectorAll<HTMLButtonElement>(':scope > .tab-list > button')) {
		const on = b.textContent === label;
		b.setAttribute('aria-selected', String(on));
		b.tabIndex = on ? 0 : -1;
	}
}

const groups = [...document.querySelectorAll<HTMLElement>('.sl-markdown-content .tabs')];
groups.forEach((group, g) => {
	const panels = [...group.querySelectorAll<HTMLElement>(':scope > .tab-panel')];
	const list = document.createElement('div');
	list.className = 'tab-list';
	list.setAttribute('role', 'tablist');
	panels.forEach((p, i) => {
		const b = document.createElement('button');
		b.type = 'button';
		b.textContent = p.dataset.label!;
		b.setAttribute('role', 'tab');
		b.id = `tab-${g}-${i}`;
		p.id = `tabpanel-${g}-${i}`;
		p.setAttribute('role', 'tabpanel');
		p.setAttribute('aria-labelledby', b.id);
		b.setAttribute('aria-controls', p.id);
		b.addEventListener('click', () => {
			localStorage.setItem(KEY, p.dataset.label!);
			for (const other of groups) select(other, p.dataset.label!);
		});
		// Arrow keys move between the tabs of one group.
		b.addEventListener('keydown', (e) => {
			if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
			const bs = [...list.children] as HTMLButtonElement[];
			const next = bs[(bs.indexOf(b) + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
			next.focus();
			next.click();
		});
		list.append(b);
	});
	group.prepend(list);
	select(group, panels[0].dataset.label!);
	const saved = localStorage.getItem(KEY);
	if (saved) select(group, saved);
});
