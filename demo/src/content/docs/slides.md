---
title: Slides
description: A slide deck in Markdown, with a viewer that presents it full screen.
---

:::deck
- **present**: Present
- **from**: Present from slide {n}
- **previous**: Previous slide
- **next**: Next slide
- **close**: Close (Esc)
- **counter**: {n} / {total}
- **exam**: Exam material
:::

The page shows the slides one under the other, so they can be read, searched and printed. **Present** shows them one at a time, full screen; the arrow keys, space and a swipe move between them. Each slide picks the arrangement of its text and pictures that fills it best.

::::slide{layout="title"}
## A deck in Markdown

starlight-courseware
::::

::::slide
## Text and a picture

- The first heading is the title.
- Paragraphs of images, videos and widgets are the pictures.
- The rest is the text.

![A switch](./images/switch.svg "An image's title becomes its caption")
::::

::::slide{layout="wide"}
## Two pictures

The pictures share the room under the text.

![A switch](./images/switch.svg)
![A chip](./images/chip.svg)
::::

::::slide{layout="media"}
## A diagram on a slide

:::diagram{src="logic-gates"}
- **title**: AND, OR and XOR on the same two inputs
- **rest**: Click A or B to switch it between 0 and 1.
- **a**: A
- **b**: B
- **and**: &
- **or**: ≥1
- **xor**: =1
- **and-out**: A AND B
- **or-out**: A OR B
- **xor-out**: A XOR B
:::
::::

::::slide{exam}
## Exam material

A slide marked `exam` carries a label.
::::

## The blocks

```markdown
:::deck
- **present**: Present
...
:::

::::slide{layout="split"}
## Title

- text

![A switch](./images/switch.svg "Caption")
::::
```

Layouts: `split` (text left, pictures right, the default), `wide` (pictures under the text), `media` (only pictures), `title`, `center`. Options: `text="60%"` sets the text column of `split`, `size="small"` makes dense text smaller, `cols="2"` puts the pictures in a grid of 2 columns, `lead` makes the first picture of the grid twice as big, `exam` marks exam material. Most slides need none of them.
