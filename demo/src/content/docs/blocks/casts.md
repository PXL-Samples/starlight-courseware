---
title: Terminal recordings
description: An asciinema recording, played in the page in the theme's colors.
---

A recording made with [asciinema](https://asciinema.org/) goes in `public/casts/`. The block plays it; the text can be selected and copied.

:::cast{src="hello"}
- **title**: Saying hello in a terminal
- **caption**: Press **space** to pause, or click the bar to jump.
:::

```markdown
:::cast{src="hello"}
- **title**: Saying hello in a terminal
- **caption**: Press **space** to pause, or click the bar to jump.
:::
```

`tools/record-cast.sh` in the plugin's repository records a list of commands as a cast, with typing at a readable speed.
