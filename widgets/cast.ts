// A terminal recording: :::cast{src="proc-sys"} plays public/casts/proc-sys.cast with the asciinema
// player (https://docs.asciinema.org/manual/player/). The block holds the title (read by screen
// readers) and the caption under the player:
//
//   :::cast{src="proc-sys"}
//   - **title**: Reading /proc and /sys in a terminal
//   - **caption**: The commands of the lab, typed in a terminal.
//   :::
//
// Options in the braces: start="0:04" (the picture before playing; default: the first output),
// speed="1.5", rows="16" (taller recordings are scaled to the width).
// Record with asciinema itself (asciinema rec file.cast), or with scripts/casts/record.sh.
import * as AsciinemaPlayer from 'asciinema-player';
import 'asciinema-player/dist/bundle/asciinema-player.css';
import { texts, stage, props } from './_kit';

export default function cast(el: HTMLElement) {
	const tx = texts(el);
	const p = props(el);
	const st = stage(el);
	const box = document.createElement('div');
	box.className = 'cast-player';
	box.setAttribute('role', 'region');
	box.setAttribute('aria-label', tx.plain('title'));
	st.append(box);
	const cap = document.createElement('p');
	cap.className = 'fig-cap';
	cap.innerHTML = tx.html('caption');
	st.append(cap);

	const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
	AsciinemaPlayer.create(`${base}casts/${p.src}.cast`, box, {
		theme: 'course',
		fit: 'width',
		preload: true,
		// Long pauses (the recorder thinking) are cut to 1.5 s.
		idleTimeLimit: 1.5,
		poster: `npt:${p.start ?? '0:04'}`,
		speed: p.speed ? Number(p.speed) : 1,
		...(p.rows ? { rows: Number(p.rows) } : {}),
		terminalFontFamily: "'JetBrains Mono', ui-monospace, Consolas, monospace",
	});
}
