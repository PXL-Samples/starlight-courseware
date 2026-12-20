// An example widget: :::counter in a page. Every text comes from the block's list; this file holds
// only behavior. The helpers come from the package: starlight-courseware/kit (texts, buttons) and
// starlight-courseware/canvas (drawing).
import { texts, stage, button } from 'starlight-courseware/kit';

export default function counter(el: HTMLElement) {
	const tx = texts(el);
	const s = stage(el);
	const out = document.createElement('p');
	out.innerHTML = tx.html('start');
	let n = 0;
	button(s, tx.plain('btn'), () => {
		n++;
		out.innerHTML = tx.html('msg', { n });
	});
	s.append(out);
}
