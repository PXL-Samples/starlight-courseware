# Diagrams as data

A diagram is a YAML file in the site's `src/diagrams/`. A page shows it with a block:

```markdown
:::diagram{src="kernel-stack"}
![User space, kernel space and hardware](./images/kernel-stack.svg)

- **title**: User space, kernel space and hardware
- **rest**: The caption under the picture at rest.
- **scenario.write**: A write() to a file
- **write.1**: Caption of step 1 of the story "write".
- **write.1.token**: write(fd, buf, 5)
- **user-space**: User space (user mode)
- **apps**: Applications
  - your program, a shell
:::
```

The YAML file holds the picture: the shapes, where they are, their ids and styles, and the stories. The block in the Markdown holds every word: the title (for screen readers), the caption at rest, the names of the stories, the caption of every step (`<story>.<step number>`), and the text of every part under its id (see "Texts in the page"). The image inside the block is the fallback for print and for a browser without JavaScript.

`widgets/_diagram.ts` draws it. Shapes go on a canvas; every label is HTML on top of it, so students can select it, find it with Ctrl-F, and screen readers read it. Colors follow the dark and light theme.

## The file

```yaml
# What the diagram shows, and the sources of its facts.
size: [800, 560]        # the drawing area; the picture is scaled to the page width
text: page              # every text is in the page, under the part's id

parts:                  # drawn in this order: later parts lie on top
  - band: user-space    # the kind of part, then its id
    color: user
    at: [20, 24, 760, 122]
  - box: apps
    lines: small mute   # the style of the lines under the title
    color: user
    at: [40, 48, 220, 72]

stories:                # optional; without stories the diagram is a still picture
  write:
    - focus: [apps, libc]
      token: { path: [apps, libc] }   # its text: write.1.token in the page
```

## Parts

The tables below also list the older form without `text: page`, where the label is written after the kind and `sub` and `lines` hold text; no diagram uses it any more, but the code still reads it.

| Kind | Label | Position | Other fields |
|---|---|---|---|
| `band` | title cut into the top edge (may be empty) | `at: [x, y, w, h]` | `color`, `dash`, `fill: none` |
| `box` | title (may be empty) | `at: [x, y, w, h]` | `id`, `sub`, `lines`, `align`, `pad`, `mono` (sub line in monospace), `size` (title size, default 13.5; the sub line and the lines grow with it), `icon` (`chip`, `ram`, `disk`, `nic`), `style: plain` (one normal line), `dash`, `fill: none`, `weight`, `badge`, `badge-color`, `states` |
| `arrow` | label (may be empty) | `path: [point, point, ...]` | `id`, `sub`, `label-at: point`, `align`, `color`, `dash`, `head`, `weight` |
| `line` | label | `path` | `label-at`, `align`, `weight`; drawn dotted, without a head |
| `dot` | text inside it, such as a step number (may be empty) | `at: [x, y]` (the center) | `r` (radius, default 11), `color`, `fill: none` (a ring) |
| `shape` | none | `points: [point, point, point, ...]` (closed) | `color`, `dash`, `fill: none` |
| `note` | text, wrapped | `at: [x, y]` | `width`, `align`, `color` |
| `text` | text, on one line unless `width` is given | `at: [x, y]` | `style`, `width`, `align`, `color`, `mono` |

- `color` is a role of the site theme, one meaning per color as in the house style: `user` (blue, user space), `kernel` (green), `hw` (orange: hardware, firmware, storage), `net` (purple: network, other machines), `cfg` (yellow: configuration, the thing being explained), `bad` (red), `good`, `mute` (gray, neutral), `plain` (a white note card), `ink` (text color), `hi` (moving tokens). Never a fixed color.
- `at` of a text or note is its top edge. `align` is `left` (default), `right` or `center`; x is then its left edge, right edge or middle.
- `with: [id, ...]` makes a part without its own id dim together with those parts, for example the arrow between two boxes.
- `head` of an arrow: `end` (default), `start`, `both` or `none`. `weight` is the line width (default 1.6).

## Text

Every label may use `` `code` `` for monospace, `**bold**`, and `[words]{style}` for words in another style or color inside the line: `[yes,]{good}`, `[no]{bold bad}`. The style words are those of the table below; an unknown one stops the diagram with a message.

A box shows its title, then `sub`, then its `lines`, as one block in its middle. A line names its style:

```yaml
  - box: Ring 0
    color: plain
    at: [540, 237.5, 232.5, 100]
    align: left                  # left (with pad, default 12), center (default) or right
    lines:
      - small: runs every CPU instruction
      - small: reaches all memory, page tables
      - mono: write()
```

A style is one size, with modifiers after it, the same for a `text` part (`style: small bold bad`):

| Size | Use |
|---|---|
| `title` | the title of the diagram (21.5) |
| `head` | a band or column heading (15.5, bold) |
| `name` | a box title (13.5, bold) |
| `label` | normal text (12) |
| `small` | a second line, a remark (11) |
| `mono` | code (11, monospace) |

Modifiers: `bold`, `normal`, `italic`, and a color role (`bad`, `good`, `mute`, `user`, and so on).

## Texts in the page

Every diagram has `text: page` at the top: the file holds only ids, layout and styles, and every text is in the `:::diagram` block of the page that shows it. The value after the kind is the id; `lines` names the styles of the lines, one for all or one per line:

```yaml
text: page
parts:
  - box: demand
    color: kernel
    at: [20, 255, 240, 80]
    lines: small                 # or [label bold, small]
  - box: stack
    title: small                 # the first text in this style, not as a bold box title
  - text: yes-ram
    style: small
    at: [150, 220]
```

```markdown
- **demand**: Demand paging
  - allocate a zeroed page, or read it from the file or from swap, then map it
- **stack**: stack
- **yes-ram**: **[yes,]{good}** page not in RAM yet
```

- The text after the key is the box title (leave it empty for a box with lines only); nested items are its lines, and a box wraps them to its width, so whole sentences work. For an arrow or line, the first nested item is its second line; for a text or note, nested items are more lines.
- Markdown does `code` and bold; `[words]{style}` works as in the YAML.
- Story texts: captions under `<story>.<step>`, the token of a step under `<story>.<step>.token` (`- **start.5.token**: PID 4242`). Badges name their text: `badge: kernel` on part `cpu` is `- **cpu.kernel**: kernel mode`.
- `title`, `rest`, and keys with a dot stay what they were, so no part can have those ids.
- Boxes, dots and shapes dim when a step does not focus them, and so does any part a story names; a title, band, text or arrow otherwise dims only through `with`.
- The build fails when a part, token or badge has no text, or a text has no part.

Ids are free to choose (`kept-kernel`, `page-table-b`); rename them in the YAML and the page together.

## Overlap

Parts are drawn in the order of the file: a later part lies on top of an earlier one. Boxes, dots and shapes are solid, so a label box placed after an arrow covers the arrow, as in the SVGs. All text is HTML above the drawing: a later box does not hide the text of an earlier part. No diagram needs that today; if one does, give the HTML layer the same order (a z-index per part) and draw the fills of the covering parts in it.

## Points

A point is one of:

- `vfs`: the center of the part with id `vfs`;
- `vfs.top`, `vfs.bottom`, `vfs.left`, `vfs.right`: the middle of that edge;
- `[x, y]`, where each of x and y is a number or a part: `[vfs, 383]` is straight below the center of `vfs`, `[640, drv]` at the height of the center of `drv`, `[drv.right, 300]` at its right edge.

Points that name parts move with them when you move a box.

## States

A box can change its look during a story. `states` lists the looks by name; a step switches to one with `set`:

```yaml
  - box: CPU
    id: cpu
    badge: user mode
    badge-color: user
    states:
      user: { badge: user mode, badge-color: user }
      kernel: { badge: kernel mode, badge-color: kernel }
```

A state can change `color`, `badge`, `badge-color`, `title` and `cross: true` (a red cross over the box). `default` is the look without a state.

`title` replaces the box title while the state holds, for a box whose words change, such as "nfsd: stopped" that becomes "nfsd running". Like a badge, it names its text in the page: `active: { title: active }` on part `nfsd-stopped` is `- **nfsd-stopped.active**: nfsd (NFS server) running`.

## Logic

A diagram can be a circuit the reader switches (`logic-gates`, `half-adder`, `full-adder`):

```yaml
- box: a
  logic: input        # a switch: a click, Enter or Space flips it between 0 and 1
  value: 1            # optional: start on 1 (the default is 0)
  digit: true         # show the value (0 or 1) in the badge
  at: [40, 90, 110, 56]
- arrow:
  logic: a & b        # any part: 1 or 0, computed from the switches
  head: none
  path: [[470, 65], [600, 65]]
```

An expression uses the ids of other logic parts, `0` and `1`, `!` (not), `&` (and), `^` (xor), `|` (or) and parentheses; `!` binds first, then `&`, `^` and `|`, as in C. A part that is 1 takes its state `on`, green when it has none; a part that is 0 takes its state `off`, its own look when it has none. A switch must be a box with an id. `npm run check:diagrams` reports an expression that names a part without `logic`, or one that depends on itself.

## Steps

| Field | Meaning |
|---|---|
| `focus: [id, ...]` | the parts this step is about; the others are dimmed. Without `focus` nothing is dimmed. |
| `token: { text, path, color }` | a label that travels along the path during the step. `color` defaults to `hi`. |
| `set: { id: state }` | switch parts to a state, halfway through the step (`set-at: 0.8` for later). It stays for the next steps. |
| `glow: [id, ...]` | let parts light up during the step. |
| `pulse: point` | a ring that grows at a point, for a crossing. |
| `dur` | seconds the step takes (default 2.4). |

The caption of step n of story `write` is the key `write.n` in the Markdown block.

## Growing the format

The format grows when a diagram needs something it cannot express. Add the field to `widgets/_diagram.ts` (reading and checking it in `readDiagram`, drawing it on the canvas or in the HTML layer), describe it here. Keep one meaning per field, and keep sentences for students in the Markdown.

## Checking

A mistake (an unknown id, a missing position, a state that does not exist) stops the diagram with a message in the browser console that names the file and the part. `npx courseware-check-diagrams` finds the same mistakes without a browser, in every page of the site (or only the pages you name: `npx courseware-check-diagrams src/content/docs/intro.md`). It skips blocks inside fenced code. Check every diagram in dark and light theme after a change.
