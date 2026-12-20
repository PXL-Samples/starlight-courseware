---
title: Widgets
description: A small interactive part, written in TypeScript, with its texts in the page.
---

A widget is a TypeScript file in the site's `src/widgets/`, named after the block: `:::counter` runs `src/widgets/counter.ts`. The file exports one function that gets the block's element. The texts stay in the page, as a list of `**key**: text` items.

:::counter
- **btn**: Add one
- **start**: Nothing counted yet.
- **msg**: Counted **{n}** times.
:::

The block:

```markdown
:::counter
- **btn**: Add one
- **start**: Nothing counted yet.
- **msg**: Counted **{n}** times.
:::
```

The widget, `src/widgets/counter.ts`:

```ts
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
```

## The helpers

- `starlight-courseware/kit`: `texts(el)` reads the texts of the block (`html(key, vars)` and `plain(key, vars)`, with `{name}` filled in), `props(el)` its attributes (`:::counter{start="5"}`), `stage(el)` the area to draw in, `button`, `row` and `message`.
- `starlight-courseware/canvas`: a `Scene` that draws an animated canvas at any width and in both themes, with helpers for boxes, arrows, tokens and badges, and the theme's palette.

A file whose name starts with `_` is a helper, not a widget. A widget is loaded only on a page that uses it. The build stops on a `:::name` block without a widget of that name, so a typo shows up before the page is published.
